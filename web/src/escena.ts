// Full-resolution scene with shared depth, 3D characters built in code and real-time CRT reconstruction.
import * as THREE from 'three';
import type { Escena } from './datos';
import { insignia, type Estado, type Hoja } from './personajes';
import { ESCENAS, type Lugar, type Sala } from './salas';
import { animarCRT, aplicarCRT, crearMaterialCRT } from './crt';
import { CRT_INICIAL, type AjustesCRT } from './ajustes-crt';
import { PALETA_GLSL, uniformesPaleta, aplicarPaleta } from './procesado';
import { calentar, crearPersonaje3D, fijarContorno, Rutinas, type Personaje3D } from './personajes3d';

export type Marca = 'ultimo' | 'escuchando' | 'ausente' | null;
export type Figura = { id: string; nombre: string; agente: string | null; hoja: Hoja; marca: Marca; estado: Estado; yo: boolean };
export type EstadoEscena = { escena: Escena; figuras: Figura[]; globo: { id: string; texto: string } | null; finalizada: boolean };
export interface Escenario { actualizar(e: EstadoEscena): void; destruir(): void }

export const CONFIG = {
  elevacion: numero('elevacion', 31),   // grados sobre el horizonte
};

function numero(nombre: string, porDefecto: number) {
  const v = Number(new URLSearchParams(location.search).get(nombre));
  return Number.isFinite(v) && v > 0 ? v : porDefecto;
}

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG_POST = /* glsl */ `
uniform sampler2D tColor, tNormal, tDepth;
uniform vec2 uRes;
uniform float uProf;
varying vec2 vUv;

${PALETA_GLSL}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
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
  vec3 lin = c.rgb * (bordeP > 0.0 ? 0.7 : bordeN > 0.0 ? 1.12 : 1.0);
  vec3 col = srgb(lin);
  gl_FragColor = vec4(reducirPaleta(col, gl_FragCoord.xy), 1.0);
}`;

type Personaje = { figura: Figura; lugar: Lugar | null; placa: HTMLElement; modelo: Personaje3D | null };

// Un solo renderizador por lienzo: three.js no libera al hacer dispose() sus 4 texturas vacías, 3 framebuffers
// de trabajo ni las variantes de programa de sombra, y el contexto del lienzo sigue vivo al rearmar la escena.
let compartido: THREE.WebGLRenderer | null = null;
function renderizadorDe(lienzo: HTMLCanvasElement) {
  if (compartido?.domElement === lienzo) return compartido;
  compartido?.dispose();
  const r = compartido = new THREE.WebGLRenderer({ canvas: lienzo, antialias: false, powerPreference: 'high-performance' });
  r.setPixelRatio(1);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  // La sombra del sol cambia poco: se rehace al mover paredes, al cambiar de sala y cada medio segundo.
  r.shadowMap.autoUpdate = false;
  return r;
}

export class Escena3D implements Escenario {
  private renderer: THREE.WebGLRenderer;
  private camara = new THREE.OrthographicCamera();
  private mundo = new THREE.Scene();
  private rtColor = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  private rtNormal = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(1, 1), samples: 4 });
  private rtPost = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private normalMat = new THREE.MeshNormalMaterial();
  private post: THREE.ShaderMaterial;
  private postEscena = new THREE.Scene();
  private crtEscena = new THREE.Scene();
  private crtMaterial: THREE.ShaderMaterial;
  private postCamara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private sala: Sala | null = null;
  private personajes = new Map<string, Personaje>();
  private destruida = false;
  private estado: EstadoEscena | null = null;
  private globo: HTMLElement;
  private giro = 0;                 // vista objetivo, en cuartos de vuelta
  private az = Math.PI / 4;         // azimut actual (animado)
  private resolucion = { w: 1, h: 1, escala: 1, mitad: 1 };
  private previo = 0;
  private ultimaSombra = -1;
  private cuadros: number[] = [];
  /**
   * Calidad automática: con menos de 50 fps durante 3 s apaga la sombra del sol y deja la mitad de las
   * partículas. Vuelve cuando pasa `espera` segundos cerca de la frecuencia medida de la pantalla (`refresco`,
   * el mejor promedio de 2 s visto): 57 fps en 60 Hz o más, 47 en 50 Hz. Si cae otra vez poco después de volver,
   * la espera se duplica (hasta 2 min): así no parpadea entre los dos estados.
   */
  private calidad = { baja: false, desde: -1, subio: -Infinity, espera: 10, calma: 0, refresco: 0 };
  private raf = 0;
  private obs: ResizeObserver;
  private entrada = new AbortController();
  private pan = new THREE.Vector2();
  private rayo = new THREE.Raycaster();
  private suelo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private arrastre: { id: number; x: number; y: number } | null = null;
  private ajustesCRT = { ...CRT_INICIAL };
  private calor = calentar(this.mundo);
  /** Personajes que se levantan, caminan y hacen cosas cuando no hablan. */
  private rutinas: Rutinas | null = null;
  movimiento = () => true;
  crt = true;
  /** Rutinas a ritmo rápido (la portada). */
  rutinasRapidas = false;

  constructor(private marco: HTMLElement, private lienzo: HTMLCanvasElement, private capa: HTMLElement, private cambioVista = (_zoom: number) => {}) {
    this.renderer = renderizadorDe(lienzo);
    this.post = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG_POST,
      uniforms: {
        tColor: { value: this.rtColor.texture }, tNormal: { value: this.rtNormal.texture }, tDepth: { value: this.rtNormal.depthTexture },
        uRes: { value: new THREE.Vector2() }, uProf: { value: 0.004 },
        ...uniformesPaleta(),
      },
    });
    this.postEscena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.crtMaterial = crearMaterialCRT(this.rtPost.texture);
    this.crtEscena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.crtMaterial));
    this.globo = document.createElement('div');
    this.globo.className = 'globo';
    capa.append(this.globo);
    this.obs = new ResizeObserver(() => this.medir());
    this.obs.observe(marco.parentElement!);
    this.medir();
    this.colocarCamara();
    this.conectarCamara();
    const vuelta = (ms: number) => { this.raf = requestAnimationFrame(vuelta); this.cuadro(ms); };
    this.raf = requestAnimationFrame(vuelta);
  }

  /** Cuadros por segundo de los últimos 2 s. */
  get fps() {
    const c = this.cuadros;
    return c.length > 1 ? Math.round(((c.length - 1) * 1000) / (c[c.length - 1] - c[0])) : 0;
  }

  get vista() { return ((this.giro % 4) + 4) % 4; }

  configurarCRT(ajustes: AjustesCRT) {
    this.ajustesCRT = { ...ajustes };
    aplicarCRT(this.crtMaterial, ajustes);
    const { w, h } = this.resolucion;
    const activo = this.crt && ajustes.intensidad > 0;
    const filas = activo ? Math.min(h, Math.round(ajustes.resolucion)) : h;
    const columnas = Math.max(1, Math.round(filas * w / h));
    this.rtPost.setSize(columnas, filas);
    this.crtMaterial.uniforms.uMediaResolution.value.set(columnas, filas);
    aplicarPaleta(this.post, ajustes.paleta, ajustes.dithering, ajustes.patronDither, activo);
  }

  acercar(factor: number, punto?: { x: number; y: number }) {
    const rect = this.lienzo.getBoundingClientRect();
    const { x, y } = punto ?? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const antes = this.puntoSuelo(x, y);
    this.camara.zoom = THREE.MathUtils.clamp(this.camara.zoom * factor, 0.65, 4);
    this.camara.updateProjectionMatrix();
    const despues = this.puntoSuelo(x, y);
    if (antes && despues) this.moverPan(antes.x - despues.x, antes.z - despues.z);
    this.colocarCamara();
    this.cambioVista(this.camara.zoom);
  }

  restablecerVista() {
    this.pan.set(0, 0);
    this.camara.zoom = 1;
    this.giro = 0;
    this.az = Math.PI / 4;
    this.camara.updateProjectionMatrix();
    this.colocarCamara();
    this.cambioVista(1);
  }

  private puntoSuelo(x: number, y: number) {
    const rect = this.lienzo.getBoundingClientRect();
    const nx = (x - rect.left) / rect.width * 2 - 1, ny = 1 - (y - rect.top) / rect.height * 2;
    const k = this.crt ? this.crtMaterial.uniforms.uCrtWarp.value * 0.1 : 0;
    // Screen glass coordinates -> scene coordinates, using the shader's curve().
    this.rayo.setFromCamera(new THREE.Vector2(nx * (1 + ny * ny * k), ny * (1 + nx * nx * k)), this.camara);
    return this.rayo.ray.intersectPlane(this.suelo, new THREE.Vector3());
  }

  private moverPan(x: number, z: number) {
    this.pan.x = THREE.MathUtils.clamp(this.pan.x + x, -8, 8);
    this.pan.y = THREE.MathUtils.clamp(this.pan.y + z, -8, 8);
  }

  private desplazar(x: number, y: number, dx: number, dy: number) {
    const antes = this.puntoSuelo(x, y), despues = this.puntoSuelo(x + dx, y + dy);
    if (antes && despues) this.moverPan(antes.x - despues.x, antes.z - despues.z);
    this.colocarCamara();
  }

  private terminarArrastre = () => {
    const id = this.arrastre?.id;
    this.arrastre = null;
    this.lienzo.classList.remove('arrastrando');
    if (id !== undefined && this.lienzo.hasPointerCapture(id)) this.lienzo.releasePointerCapture(id);
  };

  private conectarCamara() {
    const canvas = this.lienzo, signal = this.entrada.signal;
    canvas.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const unidad = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
      this.acercar(Math.exp(-THREE.MathUtils.clamp(e.deltaY * unidad, -500, 500) * 0.0014), { x: e.clientX, y: e.clientY });
    }, { passive: false, signal });
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !e.isPrimary || e.pointerType === 'touch') return;
      e.preventDefault();
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      this.arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.classList.add('arrastrando');
    }, { signal });
    canvas.addEventListener('pointermove', e => {
      const a = this.arrastre;
      if (!a || a.id !== e.pointerId) return;
      if (!(e.buttons & 1)) { this.terminarArrastre(); return; }
      this.desplazar(a.x, a.y, e.clientX - a.x, e.clientY - a.y);
      a.x = e.clientX; a.y = e.clientY;
    }, { signal });
    for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(tipo, this.terminarArrastre, { signal });
    window.addEventListener('blur', this.terminarArrastre, { signal });
    canvas.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '+' || e.key === '=') this.acercar(1.2);
      else if (e.key === '-') this.acercar(1 / 1.2);
      else if (e.key === 'Home' || e.key === '0') this.restablecerVista();
      else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        const rect = canvas.getBoundingClientRect();
        this.desplazar(rect.left + rect.width / 2, rect.top + rect.height / 2,
          e.key === 'ArrowLeft' ? 60 : e.key === 'ArrowRight' ? -60 : 0,
          e.key === 'ArrowUp' ? 60 : e.key === 'ArrowDown' ? -60 : 0);
      } else return;
      e.preventDefault();
    }, { signal });
  }

  girar(dir: 1 | -1) {
    this.giro += dir;
    if (!this.movimiento()) this.az = Math.PI / 4 + this.giro * (Math.PI / 2);
  }

  actualizar(e: EstadoEscena) {
    if (!this.sala || this.sala.escena !== e.escena) this.ponerSala(e.escena);
    if (this.estado?.finalizada !== e.finalizada) this.sala!.finalizar(e.finalizada);
    const vivos = new Set(e.figuras.map(f => f.id));
    for (const [id, p] of this.personajes) if (!vivos.has(id)) { this.quitarPersonaje(p); this.personajes.delete(id); }
    e.figuras.forEach((f, i) => {
      let p = this.personajes.get(f.id);
      if (!p || p.figura.hoja !== f.hoja) {
        if (p) this.quitarPersonaje(p);
        p = this.crearPersonaje(f);
        this.personajes.set(f.id, p);
      }
      p.figura = f;
      p.lugar = this.lugarPara(i);
      p.modelo?.sentar(p.lugar);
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
    this.destruida = true;
    this.terminarArrastre();
    this.entrada.abort();
    cancelAnimationFrame(this.raf);
    this.obs.disconnect();
    this.rtColor.dispose();
    this.rtNormal.dispose();
    this.rtPost.dispose();
    this.post.dispose();
    this.crtMaterial.dispose();
    this.normalMat.dispose();
    this.calor.liberar();
    if (this.sala) this.liberarSala();
    for (const p of this.personajes.values()) this.quitarPersonaje(p);
    for (const scene of [this.postEscena, this.crtEscena]) scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    // The canvas keeps its WebGL context: leave unpack state clean for the next renderer (Light view, retry).
    this.renderer.resetState();
    this.capa.innerHTML = '';
  }

  private quitarPersonaje(p: Personaje) {
    p.modelo?.liberar();
    p.placa.remove();
  }

  private liberarSala() {
    this.mundo.remove(this.sala!.grupo);
    this.sala!.grupo.traverse(o => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
        o.geometry.dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
        for (const m of [o.material].flat() as THREE.MeshLambertMaterial[]) { m.dispose(); m.map?.dispose(); m.emissiveMap?.dispose(); }
      }
      if (o instanceof THREE.DirectionalLight || o instanceof THREE.PointLight || o instanceof THREE.SpotLight) o.shadow.dispose();
    });
  }

  private lugarPara(i: number): Lugar | null {
    const s = this.sala!;
    return s.asientos[i] ?? null;
  }

  private ponerSala(escena: Escena) {
    if (this.sala) this.liberarSala();
    const s = this.sala = ESCENAS[escena].crear();
    this.mundo.add(s.grupo);
    this.mundo.background = new THREE.Color(s.fondo);
    this.calidad.calma = performance.now() / 1000 + 4;
    this.ponerCalidad(this.calidad.baja);
    this.sala.finalizar(!!this.estado?.finalizada);
    this.rutinas = new Rutinas(s, this.rutinasRapidas || undefined);
  }

  private crearPersonaje(f: Figura): Personaje {
    const placa = document.createElement('div');
    placa.className = 'placa';
    this.capa.append(placa);
    const semilla = [...f.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
    const p: Personaje = { figura: f, lugar: null, placa, modelo: null };
    crearPersonaje3D(f.hoja.id, semilla).then(m => {
      if (this.destruida || this.personajes.get(f.id) !== p) { m.liberar(); return; }
      p.modelo = m;
      this.mundo.add(m.grupo);
      m.sentar(p.lugar);
    }).catch(error => {
      if (this.destruida || this.personajes.get(f.id) !== p) return;
      placa.textContent = `${f.nombre} · character unavailable`;
      console.error(error);
    });
    return p;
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
    const controles = caja.querySelector<HTMLElement>('.controles');
    const reserva = controles && window.innerWidth <= 700 ? controles.offsetHeight + 14 : 0;
    const alto = Math.max(64, caja.clientHeight - reserva);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1_500_000 / Math.max(1, caja.clientWidth * alto)));
    const w = Math.max(64, Math.round(caja.clientWidth * dpr));
    const h = Math.max(64, Math.round(alto * dpr));
    this.resolucion = { ...this.resolucion, w, h, escala: dpr };
    this.renderer.setSize(w, h, false);
    this.rtColor.setSize(w, h);
    this.rtNormal.setSize(w, h);
    this.crtMaterial.uniforms.resolution.value.set(w, h);
    this.crtMaterial.uniforms.uDisplayScale.value = dpr;
    this.configurarCRT(this.ajustesCRT);
    this.post.uniforms.uRes.value.set(w, h);
    this.marco.style.width = `${w / dpr}px`;
    this.marco.style.height = `${h / dpr}px`;
    const e = THREE.MathUtils.degToRad(CONFIG.elevacion);
    const R = 5.22 * Math.SQRT2;
    const altoNecesario = (3.5 * Math.cos(e) + 2 * R * Math.sin(e)) / 2 * 1.06;
    this.resolucion.mitad = Math.max(altoNecesario, (R * 1.04) / (w / h));
    Object.assign(this.camara, { left: -this.resolucion.mitad * w / h, right: this.resolucion.mitad * w / h, top: this.resolucion.mitad, bottom: -this.resolucion.mitad, near: 0.1, far: 80 });
    this.camara.updateProjectionMatrix();
    this.post.uniforms.uProf.value = 0.2 / (80 - 0.1);
  }

  private colocarCamara() {
    const e = THREE.MathUtils.degToRad(CONFIG.elevacion), dist = 40;
    const objetivo = new THREE.Vector3(this.pan.x, 1.25, this.pan.y);
    const cam = this.camara;
    cam.position.set(Math.sin(this.az) * Math.cos(e), Math.sin(e), Math.cos(this.az) * Math.cos(e)).multiplyScalar(dist).add(objetivo);
    cam.lookAt(objetivo);
    cam.updateMatrixWorld();
  }

  private cuadro(ms: number) {
    const dt = Math.min(0.1, Math.max(0, (ms - (this.previo || ms)) / 1000)), t = ms / 1000;
    this.previo = ms;
    const mov = this.movimiento();
    this.cuadros.push(ms);
    while (this.cuadros.length > 2 && ms - this.cuadros[0] > 2000) this.cuadros.shift();
    if (!this.sala || !this.estado) return;
    this.vigilarCalidad(t);

    const meta = Math.PI / 4 + this.giro * (Math.PI / 2);
    this.az = mov ? this.az + (meta - this.az) * Math.min(1, dt * 7) : meta;
    if (Math.abs(meta - this.az) < 0.001) this.az = meta;
    this.colocarCamara();

    const haciaCam = new THREE.Vector2(Math.sin(this.az), Math.cos(this.az));
    // Con alguien caminando, la sombra lo sigue más seguido.
    if (t - this.ultimaSombra > (this.rutinas?.dePie ? 0.1 : 0.5)) { this.renderer.shadowMap.needsUpdate = true; this.ultimaSombra = t; }
    for (const p of this.sala.paredes) {
      const objetivo = p.normal.x * haciaCam.x + p.normal.z * haciaCam.y > 0.2 ? 0.08 : 1;
      if (p.baja !== objetivo) this.renderer.shadowMap.needsUpdate = true;
      p.baja = mov ? p.baja + (objetivo - p.baja) * Math.min(1, dt * 9) : objetivo;
      p.grupo.scale.y = p.baja;
      p.grupo.children.forEach((c, i) => { if (i > 1) c.visible = p.baja > 0.92; });
    }
    this.sala.animar(t, mov, this.calidad.baja);
    this.animarPersonajes(t, dt, mov);
    animarCRT(this.crtMaterial, t, mov, this.crt, this.ajustesCRT);
    this.render();
    this.calor?.esconder();
    this.ubicarCapa();
  }

  private vigilarCalidad(t: number) {
    const c = this.calidad, fps = this.fps;
    if (this.cuadros.length < 2 || t < c.calma) { c.desde = -1; return; } // armar la sala da un tirón: no cuenta
    // rAF no pasa de la pantalla. ponytail: un equipo lento que nunca la alcanza reintenta con la espera creciente.
    if (this.cuadros[this.cuadros.length - 1] - this.cuadros[0] > 1500) c.refresco = Math.max(c.refresco, fps);
    const cambia = c.baja ? fps >= Math.min(57, c.refresco - 3) : fps < 50;
    if (!cambia) { c.desde = -1; return; }
    if (c.desde < 0) c.desde = t;
    if (t - c.desde < (c.baja ? c.espera : 3)) return;
    c.desde = -1;
    if (c.baja) c.subio = t;
    else c.espera = t - c.subio < 30 ? Math.min(c.espera * 2, 120) : 10;
    this.ponerCalidad(!c.baja);
  }

  private ponerCalidad(baja: boolean) {
    this.calidad.baja = baja;
    this.lienzo.dataset.calidad = baja ? 'baja' : 'alta';
    // Se apaga con su intensidad y sin rehacer el mapa (ver `render`): cambiar castShadow recompila todos los
    // materiales, un tirón de medio segundo justo en el equipo lento.
    this.sala?.grupo.traverse(o => { if (o instanceof THREE.DirectionalLight) o.shadow.intensity = baja ? 0 : 1; });
    this.renderer.shadowMap.needsUpdate = true;
  }

  private animarPersonajes(t: number, dt: number, mov: boolean) {
    const fin = !!this.estado?.finalizada;
    const quienHabla = [...this.personajes.values()].find(p => p.figura.estado === 'habla' && p.lugar);
    const dondeHabla = quienHabla && (quienHabla.modelo?.grupo.position ?? quienHabla.lugar!.pos);
    this.rutinas?.cuadro([...this.personajes.values()].flatMap(p => (p.modelo && p.lugar ? [{ modelo: p.modelo, estado: p.figura.estado }] : [])), t, mov, this.calidad.baja, fin);
    for (const p of this.personajes.values()) {
      if (p.lugar && p.modelo) p.modelo.animar(p.figura.estado, t, dt, mov, fin, quienHabla && quienHabla !== p ? dondeHabla! : null);
    }
  }

  private render() {
    const r = this.renderer, cam = this.camara;
    // Contorno 3D: un píxel de la imagen final (240 filas con Soft CRT).
    fijarContorno((cam.top - cam.bottom) / cam.zoom / this.rtPost.height);
    if (this.calidad.baja) r.shadowMap.needsUpdate = false;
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
    cam.layers.enableAll();
    this.mundo.background = fondo;

    r.setRenderTarget(this.rtPost);
    r.render(this.postEscena, this.postCamara);
    r.setRenderTarget(null);
    r.render(this.crtEscena, this.postCamara);
  }

  private ubicarCapa() {
    const { w, h, escala } = this.resolucion, paso = 1 / escala;
    const v = new THREE.Vector3();
    const enPantalla = (p: Personaje) => {
      if (p.modelo) p.modelo.cima(v);
      else v.set(0, 0.72, 0).add(p.lugar!.pos); // todavía armándose: sobre el asiento
      v.project(this.camara);
      if (this.crt) {
        // Invert Shader Boss's curve() so DOM labels follow the glass projection.
        const x = v.x, y = v.y, k = this.crtMaterial.uniforms.uCrtWarp.value * 0.1;
        for (let i = 0; i < 3; i++) {
          v.x = x / (1 + v.y * v.y * k);
          v.y = y / (1 + v.x * v.x * k);
        }
      }
      return [((v.x + 1) / 2) * w * paso, ((1 - v.y) / 2) * h * paso];
    };
    const habla = this.globo.classList.contains('visible') ? this.globo.dataset.id : null;
    this.globo.hidden = true;
    for (const p of this.personajes.values()) {
      if (!p.lugar) { p.placa.hidden = true; continue; }
      const [x, y] = enPantalla(p);
      p.placa.hidden = x < 0 || x > w * paso || y < 0 || y > h * paso;
      p.placa.classList.toggle('callada', p.figura.id === habla);
      p.placa.style.transform = `translate(${x}px, ${y - 4}px) translate(-50%, -100%)`;
      if (p.figura.id === habla) {
        this.globo.hidden = p.placa.hidden;
        const ancho = this.globo.offsetWidth, max = w * paso;
        const gx = Math.min(max - ancho / 2 - 6, Math.max(ancho / 2 + 6, x));
        this.globo.style.transform = `translate(${gx}px, ${y - 8}px) translate(-50%, -100%)`;
        this.globo.style.setProperty('--cola', `${x - gx}px`);
      }
    }
  }
}

const corto = (n: string) => n.length > 14 ? n.slice(0, 13) + '…' : n;
