// Render de la escena: cámara ortográfica que gira de a 90°, objetivo de baja resolución escalado sin suavizado,
// contornos por profundidad y normales, y paleta cuantizada por escena. Los personajes son billboards.
import * as THREE from 'three';
import type { Escena } from './datos';
import { cuadroDe, insignia, type Estado, type Hoja, type NombreVista } from './personajes';
import { ESCENAS, type Lugar, type Sala } from './salas';
import { CRT_FRAGMENT } from './crt';

export type Marca = 'ultimo' | 'escuchando' | 'ausente' | null;
export type Figura = { id: string; nombre: string; agente: string | null; hoja: Hoja; marca: Marca; estado: Estado; yo: boolean };
export type EstadoEscena = { escena: Escena; figuras: Figura[]; globo: { id: string; texto: string } | null; finalizada: boolean };
export interface Escenario { actualizar(e: EstadoEscena): void; destruir(): void }

export const CONFIG = {
  elevacion: numero('elevacion', 31),   // grados sobre el horizonte
  pixel: numero('pixel', 0),            // píxeles CSS por píxel del render; 0 = automático (~430 de ancho)
  dither: 0.035,
  altoReal: 1.3,                        // cuadro completo: ocho plazas separadas en las cuatro vistas
};

function numero(nombre: string, porDefecto: number) {
  const v = Number(new URLSearchParams(location.search).get(nombre));
  return Number.isFinite(v) && v > 0 ? v : porDefecto;
}

const CAPA_PERSONAJES = 1;

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const VERT_PERSONAJE = /* glsl */ `
uniform vec2 uApoyo, uMira;
uniform float uAlto, uAncho, uPie, uAvance;
varying vec2 vUv;
void main() {
  vUv = uv;
  float bajo = 1.0 - uv.y - uApoyo.y;
  float longitud = uPie - uApoyo.y;
  float rodilla = min(4.0, max(1.0, floor(longitud * 64.0 * 0.4))) / 64.0;
  float muslo = clamp(bajo / rodilla, 0.0, 1.0);
  float pierna = max(0.0, bajo - rodilla) / (longitud - rodilla);
  // Thigh rests above the cushion; the shin drops only after the knee clears its edge.
  float altura = max(-bajo, 0.0) - pierna * longitud + 0.012 * muslo * (1.0 - min(pierna, 1.0));
  vec3 p = vec3((uv.x - uApoyo.x) * uAncho, altura * uAlto, 0.0);
  vec4 mundo = modelMatrix * vec4(p, 1.0);
  vec2 der = normalize(modelMatrix[0].xz);
  vec2 transversal = vec2(uMira.y, -uMira.x);
  if (dot(transversal, der) < 0.0) transversal = -transversal;
  // Both knees share the real chair edge, including the leg farther from the camera.
  mundo.xz += (uMira * uAvance + (transversal - der) * p.x) * muslo;
  gl_Position = projectionMatrix * viewMatrix * mundo;
}`;

const FRAG_PERSONAJE = /* glsl */ `
uniform sampler2D uMapa; uniform vec4 uRect; uniform float uEspejo, uModoNormal, uBrillo, uApagado;
varying vec2 vUv;
void main() {
  vec2 uv = vec2(uEspejo > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y);
  vec4 c = texture2D(uMapa, uRect.xy + uv * uRect.zw);
  if (c.a < 0.5) discard;
  if (uModoNormal > 0.5) { gl_FragColor = vec4(0.5, 0.5, 1.0, 1.0); return; }
  vec3 col = c.rgb;
  float g = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(g) * 0.75, uApagado * 0.75) * (1.0 + uBrillo);
  gl_FragColor = vec4(col, 0.5); // alfa 0.5 marca "personaje": el post no lo cuantiza
}`;

const FRAG_POST = /* glsl */ `
uniform sampler2D tColor, tNormal, tDepth;
uniform vec2 uRes;
uniform vec3 uPal[32]; uniform vec3 uLab[32]; uniform int uN;
uniform float uProf, uDither;
varying vec2 vUv;

vec3 oklab(vec3 c) {
  c = max(c, 0.0);
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  l = pow(l, 1.0 / 3.0); m = pow(m, 1.0 / 3.0); s = pow(s, 1.0 / 3.0);
  return vec3(0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
              1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
              0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 paleta(vec3 lin, float desv) {
  vec3 p = oklab(lin); p.x += desv;
  float mejor = 1e9; vec3 r = uPal[0];
  for (int i = 0; i < 32; i++) {
    if (i >= uN) break;
    vec3 d = p - uLab[i]; d.x *= 1.4;
    float e = dot(d, d);
    if (e < mejor) { mejor = e; r = uPal[i]; }
  }
  return r;
}
float bayer(vec2 f) {
  ivec2 p = ivec2(mod(f, 4.0));
  int i = p.x + p.y * 4;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return float(m[i]) / 16.0 - 0.47;
}
void main() {
  vec2 px = 1.0 / uRes;
  vec4 c = texture2D(tColor, vUv);
  float d = texture2D(tDepth, vUv).r;
  vec3 n = texture2D(tNormal, vUv).rgb * 2.0 - 1.0;
  float prof = 0.0, nor = 0.0;
  vec2 ofs[4] = vec2[4](vec2(1, 0), vec2(-1, 0), vec2(0, 1), vec2(0, -1));
  for (int i = 0; i < 4; i++) {
    vec2 q = vUv + ofs[i] * px;
    float dv = texture2D(tDepth, q).r;
    prof += clamp(dv - d, 0.0, 1.0);
    vec3 nv = texture2D(tNormal, q).rgb * 2.0 - 1.0;
    float lado = smoothstep(-0.01, 0.01, dot(n - nv, vec3(1.0, 1.0, 1.0)));
    float cerca = 1.0 - smoothstep(0.0, uProf, d - dv);
    nor += (1.0 - dot(n, nv)) * lado * cerca;
  }
  float bordeP = step(uProf, prof);
  float bordeN = step(0.4, nor) * (1.0 - bordeP);
  vec3 lin = c.rgb * (bordeP > 0.0 ? 0.32 : bordeN > 0.0 ? 1.55 : 1.0);
  bool personaje = c.a < 0.75;
  vec3 col = personaje && bordeP == 0.0 ? srgb(lin) : paleta(lin, personaje ? 0.0 : bayer(gl_FragCoord.xy) * uDither);
  gl_FragColor = vec4(col, 1.0);
}`;

type Personaje = { figura: Figura; mesh: THREE.Mesh; mat: THREE.ShaderMaterial; lugar: Lugar | null; brillo: number; placa: HTMLElement };

export class Escena3D implements Escenario {
  private renderer: THREE.WebGLRenderer;
  private camara = new THREE.OrthographicCamera();
  private mundo = new THREE.Scene();
  private rtColor = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private rtNormal = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(1, 1) });
  private rtPost = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private normalMat = new THREE.MeshNormalMaterial();
  private post: THREE.ShaderMaterial;
  private postEscena = new THREE.Scene();
  private crtEscena = new THREE.Scene();
  private crtMaterial: THREE.ShaderMaterial;
  private postCamara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private sala: Sala | null = null;
  private personajes = new Map<string, Personaje>();
  private texturas = new Map<string, THREE.Texture>();
  private estado: EstadoEscena | null = null;
  private globo: HTMLElement;
  private giro = 0;                 // vista objetivo, en cuartos de vuelta
  private az = Math.PI / 4;         // azimut actual (animado)
  private baja = { w: 1, h: 1, s: 1, mitad: 1 };
  private previo = 0;
  private cuadros: number[] = [];
  private raf = 0;
  private obs: ResizeObserver;
  movimiento = () => true;
  crt = true;

  constructor(private marco: HTMLElement, lienzo: HTMLCanvasElement, private capa: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.post = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG_POST,
      uniforms: {
        tColor: { value: this.rtColor.texture }, tNormal: { value: this.rtNormal.texture }, tDepth: { value: this.rtNormal.depthTexture },
        uRes: { value: new THREE.Vector2() }, uPal: { value: [] }, uLab: { value: [] }, uN: { value: 0 },
        uProf: { value: 0.004 }, uDither: { value: CONFIG.dither },
      },
    });
    this.postEscena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.crtMaterial = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: CRT_FRAGMENT,
      uniforms: { tImage: { value: this.rtPost.texture }, uSourceSize: { value: new THREE.Vector2() }, uEnabled: { value: 1 } },
    });
    this.crtEscena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.crtMaterial));
    this.globo = document.createElement('div');
    this.globo.className = 'globo';
    capa.append(this.globo);
    this.obs = new ResizeObserver(() => this.medir());
    this.obs.observe(marco.parentElement!);
    this.medir();
    const vuelta = (ms: number) => { this.raf = requestAnimationFrame(vuelta); this.cuadro(ms); };
    this.raf = requestAnimationFrame(vuelta);
  }

  /** Cuadros por segundo de los últimos 2 s. */
  get fps() {
    const c = this.cuadros;
    return c.length > 1 ? Math.round(((c.length - 1) * 1000) / (c[c.length - 1] - c[0])) : 0;
  }

  get vista() { return ((this.giro % 4) + 4) % 4; }

  girar(dir: 1 | -1) {
    this.giro += dir;
    if (!this.movimiento()) this.az = Math.PI / 4 + this.giro * (Math.PI / 2);
  }

  actualizar(e: EstadoEscena) {
    if (!this.sala || this.sala.escena !== e.escena) this.ponerSala(e.escena);
    if (this.estado?.finalizada !== e.finalizada) this.sala!.finalizar(e.finalizada);
    const vivos = new Set(e.figuras.map(f => f.id));
    for (const [id, p] of this.personajes) if (!vivos.has(id)) { this.mundo.remove(p.mesh); p.placa.remove(); this.personajes.delete(id); }
    e.figuras.forEach((f, i) => {
      let p = this.personajes.get(f.id);
      if (!p || p.figura.hoja !== f.hoja) {
        if (p) { this.mundo.remove(p.mesh); p.placa.remove(); }
        p = this.crearPersonaje(f);
        this.personajes.set(f.id, p);
      }
      p.figura = f;
      p.lugar = this.lugarPara(i);
      p.mesh.visible = !!p.lugar;
      if (p.lugar) p.mesh.position.copy(p.lugar.pos);
      this.pintarPlaca(p);
    });
    this.estado = e;
    const hablando = e.globo && this.personajes.get(e.globo.id);
    if (e.globo && hablando?.lugar) {
      this.globo.innerHTML = '';
      const quien = document.createElement('b');
      quien.textContent = hablando.figura.nombre;
      const texto = document.createElement('span');
      texto.textContent = e.globo.texto;
      this.globo.append(quien, texto);
      this.globo.dataset.id = e.globo.id;
      this.globo.classList.add('visible');
    } else this.globo.classList.remove('visible');
  }

  destruir() {
    cancelAnimationFrame(this.raf);
    this.obs.disconnect();
    this.rtColor.dispose();
    this.rtNormal.dispose();
    this.rtPost.dispose();
    this.post.dispose();
    this.crtMaterial.dispose();
    for (const scene of [this.postEscena, this.crtEscena]) scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.renderer.dispose();
    this.capa.innerHTML = '';
  }

  private lugarPara(i: number): Lugar | null {
    const s = this.sala!;
    return s.asientos[i] ?? null;
  }

  private ponerSala(escena: Escena) {
    if (this.sala) {
      this.mundo.remove(this.sala.grupo);
      this.sala.grupo.traverse(o => {
        if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); (o.material as THREE.MeshLambertMaterial).map?.dispose(); }
      });
    }
    const s = this.sala = ESCENAS[escena].crear();
    this.mundo.add(s.grupo);
    this.mundo.background = new THREE.Color(s.fondo);
    const pal = s.paleta.slice(0, 32).map(h => new THREE.Color(h));
    const lab = pal.map(c => { const l = c.clone(); return new THREE.Vector3(...oklab([l.r, l.g, l.b])); });
    const srgbPal = pal.map(c => { const o = c.clone().convertLinearToSRGB(); return new THREE.Vector3(o.r, o.g, o.b); });
    while (srgbPal.length < 32) { srgbPal.push(srgbPal[0]); lab.push(lab[0]); }
    this.post.uniforms.uPal.value = srgbPal;
    this.post.uniforms.uLab.value = lab;
    this.post.uniforms.uN.value = Math.min(32, s.paleta.length);
    this.sala.finalizar(!!this.estado?.finalizada);
  }

  private textura(h: Hoja) {
    let t = this.texturas.get(h.id);
    if (!t) {
      t = h.imagen instanceof HTMLCanvasElement ? new THREE.CanvasTexture(h.imagen) : new THREE.Texture(h.imagen);
      t.colorSpace = THREE.SRGBColorSpace;
      // Hojas grandes (cuadros de 128 px) se reducen con mipmaps; las del tamaño del render, sin suavizar.
      const grande = h.cuadro[1] > 48;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = grande ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
      t.generateMipmaps = grande;
      t.needsUpdate = true;
      this.texturas.set(h.id, t);
    }
    return t;
  }

  private crearPersonaje(f: Figura): Personaje {
    const h = f.hoja, alto = CONFIG.altoReal, ancho = alto * h.cuadro[0] / h.cuadro[1];
    // Each pixel row can bend at the measured pelvis; the upper body stays a billboard.
    const geo = new THREE.PlaneGeometry(1, 1, 1, h.cuadro[1]);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), alto * 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT_PERSONAJE, fragmentShader: FRAG_PERSONAJE, blending: THREE.NoBlending, side: THREE.DoubleSide,
      uniforms: {
        uMapa: { value: this.textura(h) }, uRect: { value: new THREE.Vector4() }, uEspejo: { value: 0 }, uModoNormal: { value: 0 }, uBrillo: { value: 0 }, uApagado: { value: 0 },
        uApoyo: { value: new THREE.Vector2() }, uMira: { value: new THREE.Vector2() },
        uAlto: { value: alto }, uAncho: { value: ancho }, uPie: { value: h.pivote[1] }, uAvance: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.layers.set(CAPA_PERSONAJES);
    this.mundo.add(mesh);
    const placa = document.createElement('div');
    placa.className = 'placa';
    this.capa.append(placa);
    return { figura: f, mesh, mat, lugar: null, brillo: 0, placa };
  }

  private pintarPlaca(p: Personaje) {
    const f = p.figura, clave = `${f.nombre}|${f.marca}|${f.agente}|${f.yo}`;
    if (p.placa.dataset.clave === clave) return;
    p.placa.dataset.clave = clave;
    p.placa.dataset.marca = f.marca ?? '';
    p.placa.innerHTML = '';
    if (f.agente) p.placa.append(insignia(f.agente));
    const n = document.createElement('span');
    n.className = 'nombre';
    n.textContent = corto(f.nombre);
    p.placa.append(n);
    if (f.marca) p.placa.insertAdjacentHTML('beforeend', `<svg class="ic" aria-hidden="true"><use href="#i-${f.marca}"/></svg>`);
  }

  private medir() {
    const caja = this.marco.parentElement!;
    const dpr = window.devicePixelRatio || 1;
    // Automático: el render queda cerca de 430 píxeles de ancho, así un cuadro de 32 px del personaje se ve casi 1:1.
    const css = CONFIG.pixel || Math.min(6, Math.max(2, Math.round(caja.clientWidth / 430)));
    const s = Math.max(1, Math.round(css * dpr));
    const w = Math.max(64, Math.floor((caja.clientWidth * dpr) / s));
    const h = Math.max(64, Math.floor((caja.clientHeight * dpr) / s));
    this.baja = { ...this.baja, w, h, s };
    this.renderer.setSize(w * s, h * s, false);
    this.rtColor.setSize(w, h);
    this.rtNormal.setSize(w, h);
    this.rtPost.setSize(w, h);
    this.crtMaterial.uniforms.uSourceSize.value.set(w, h);
    this.post.uniforms.uRes.value.set(w, h);
    this.marco.style.width = `${(w * s) / dpr}px`;
    this.marco.style.height = `${(h * s) / dpr}px`;
    const e = THREE.MathUtils.degToRad(CONFIG.elevacion);
    const R = 5.22 * Math.SQRT2;
    const altoNecesario = (3.5 * Math.cos(e) + 2 * R * Math.sin(e)) / 2 * 1.06;
    this.baja.mitad = Math.max(altoNecesario, (R * 1.04) / (w / h));
    Object.assign(this.camara, { left: -this.baja.mitad * w / h, right: this.baja.mitad * w / h, top: this.baja.mitad, bottom: -this.baja.mitad, near: 0.1, far: 80 });
    this.camara.updateProjectionMatrix();
    this.post.uniforms.uProf.value = 0.2 / (80 - 0.1);
  }

  private colocarCamara() {
    const e = THREE.MathUtils.degToRad(CONFIG.elevacion), dist = 40;
    const objetivo = new THREE.Vector3(0, 1.25, 0);
    const cam = this.camara;
    cam.position.set(Math.sin(this.az) * Math.cos(e), Math.sin(e), Math.cos(this.az) * Math.cos(e)).multiplyScalar(dist).add(objetivo);
    cam.lookAt(objetivo);
    cam.updateMatrixWorld();
    // Ajuste a la grilla de píxeles: la cámara solo se mueve de a un píxel del render, así nada tiembla.
    const texel = (2 * this.baja.mitad) / this.baja.h;
    const der = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const arr = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const x = cam.position.dot(der), y = cam.position.dot(arr);
    cam.position.addScaledVector(der, Math.round(x / texel) * texel - x).addScaledVector(arr, Math.round(y / texel) * texel - y);
    cam.updateMatrixWorld();
  }

  private cuadro(ms: number) {
    const dt = Math.min(0.1, Math.max(0, (ms - (this.previo || ms)) / 1000)), t = ms / 1000;
    this.previo = ms;
    const mov = this.movimiento();
    this.cuadros.push(ms);
    while (this.cuadros.length > 2 && ms - this.cuadros[0] > 2000) this.cuadros.shift();
    if (!this.sala || !this.estado) return;

    const meta = Math.PI / 4 + this.giro * (Math.PI / 2);
    this.az = mov ? this.az + (meta - this.az) * Math.min(1, dt * 7) : meta;
    if (Math.abs(meta - this.az) < 0.001) this.az = meta;
    this.colocarCamara();

    const haciaCam = new THREE.Vector2(Math.sin(this.az), Math.cos(this.az));
    for (const p of this.sala.paredes) {
      const objetivo = p.normal.x * haciaCam.x + p.normal.z * haciaCam.y > 0.2 ? 0.08 : 1;
      p.baja = mov ? p.baja + (objetivo - p.baja) * Math.min(1, dt * 9) : objetivo;
      p.grupo.scale.y = p.baja;
      p.grupo.children.forEach((c, i) => { if (i > 1) c.visible = p.baja > 0.92; });
    }
    this.sala.animar(t, mov);
    this.animarPersonajes(t, dt, mov, haciaCam);
    this.render();
    this.ubicarCapa();
  }

  private animarPersonajes(t: number, dt: number, mov: boolean, haciaCam: THREE.Vector2) {
    const e = THREE.MathUtils.degToRad(CONFIG.elevacion);
    const der = new THREE.Vector2(Math.cos(this.az), -Math.sin(this.az));
    for (const p of this.personajes.values()) {
      if (!p.lugar) continue;
      const f = p.figura, habla = f.estado === 'habla';
      const frente = p.lugar.mira.dot(haciaCam);
      const vista: NombreVista = frente >= 0.7 ? 'frente' : frente <= -0.7 ? 'espalda' : p.lugar.mira.dot(der) > 0 ? 'derecha' : 'izquierda';
      const { col, fila, espejo } = cuadroDe(f.hoja, vista, f.estado, mov ? t : 0);
      const apoyo = f.hoja.apoyo[vista].punto;
      p.mat.uniforms.uApoyo.value.set(...apoyo);
      p.mat.uniforms.uMira.value.copy(p.lugar.mira);
      const avanceCadera = p.lugar.frente * 0.45;
      p.mat.uniforms.uAvance.value = p.lugar.frente - avanceCadera + 0.04;
      const img = f.hoja.imagen, [cw, ch] = f.hoja.cuadro;
      p.mat.uniforms.uRect.value.set((col * cw) / img.width, 1 - ((fila + 1) * ch) / img.height, cw / img.width, ch / img.height);
      p.mat.uniforms.uEspejo.value = espejo ? 1 : 0;
      p.brillo += ((habla ? 0.18 : 0) - p.brillo) * Math.min(1, dt * 6);
      p.mat.uniforms.uBrillo.value = p.brillo;
      p.mat.uniforms.uApagado.value = f.estado === 'ausente' ? 1 : 0;
      p.mesh.rotation.y = this.az;
      p.mesh.scale.y = 1 / Math.cos(e);
      // The pelvis stays supported while the sprite's own talking frames animate.
      p.mesh.position.copy(p.lugar.pos);
      p.mesh.position.x += p.lugar.mira.x * avanceCadera;
      p.mesh.position.z += p.lugar.mira.y * avanceCadera;
    }
  }

  private render() {
    const r = this.renderer, cam = this.camara;
    const mats = [...this.personajes.values()].map(p => p.mat);
    cam.layers.enableAll();
    r.setRenderTarget(this.rtColor);
    r.render(this.mundo, cam);

    const fondo = this.mundo.background;
    this.mundo.background = null;
    r.setClearColor(0x8080ff, 1);
    r.setRenderTarget(this.rtNormal);
    r.clear();
    cam.layers.set(0);
    this.mundo.overrideMaterial = this.normalMat;
    r.render(this.mundo, cam);
    this.mundo.overrideMaterial = null;
    cam.layers.set(CAPA_PERSONAJES);
    mats.forEach(m => { m.uniforms.uModoNormal.value = 1; });
    r.autoClear = false;
    r.render(this.mundo, cam);
    r.autoClear = true;
    mats.forEach(m => { m.uniforms.uModoNormal.value = 0; });
    cam.layers.enableAll();
    this.mundo.background = fondo;

    r.setRenderTarget(this.rtPost);
    r.render(this.postEscena, this.postCamara);
    this.crtMaterial.uniforms.uEnabled.value = this.crt ? 1 : 0;
    r.setRenderTarget(null);
    r.render(this.crtEscena, this.postCamara);
  }

  private ubicarCapa() {
    const { w, h, s } = this.baja, dpr = window.devicePixelRatio || 1, paso = s / dpr;
    const v = new THREE.Vector3();
    const enPantalla = (p: Personaje) => {
      const apoyo = p.mat.uniforms.uApoyo.value as THREE.Vector2;
      const ancho = p.mat.uniforms.uAncho.value as number;
      v.set((0.5 - apoyo.x) * ancho, apoyo.y * CONFIG.altoReal, 0).applyMatrix4(p.mesh.matrixWorld);
      v.project(this.camara);
      return [Math.round(((v.x + 1) / 2) * w) * paso, Math.round(((1 - v.y) / 2) * h) * paso];
    };
    const habla = this.globo.classList.contains('visible') ? this.globo.dataset.id : null;
    for (const p of this.personajes.values()) {
      if (!p.lugar) { p.placa.hidden = true; continue; }
      const [x, y] = enPantalla(p);
      p.placa.hidden = false;
      p.placa.classList.toggle('callada', p.figura.id === habla);
      p.placa.style.transform = `translate(${x}px, ${y - 4}px) translate(-50%, -100%)`;
      if (p.figura.id === habla) {
        const ancho = this.globo.offsetWidth, max = w * paso;
        const gx = Math.min(max - ancho / 2 - 6, Math.max(ancho / 2 + 6, x));
        this.globo.style.transform = `translate(${gx}px, ${y - 8}px) translate(-50%, -100%)`;
        this.globo.style.setProperty('--cola', `${x - gx}px`);
      }
    }
  }
}

const corto = (n: string) => n.length > 14 ? n.slice(0, 13) + '…' : n;

function oklab([r, g, b]: number[]): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
