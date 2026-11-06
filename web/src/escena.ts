// Full-resolution scene with shared depth, 3D characters built in code and real-time CRT reconstruction.
import * as THREE from 'three';
import type { Escena } from './datos';
import { insignia, lienzoVivo, tieneSprite, type Estado, type Hoja } from './personajes';
import { ESCENAS, type Lugar, type Sala } from './salas';
import { animarCRT, aplicarCRT, crearMaterialCRT } from './crt';
import { CRT_INICIAL, type AjustesCRT } from './ajustes-crt';
import { PALETA_GLSL, uniformesPaleta, aplicarPaleta } from './procesado';
import { calentar, crearPersonaje3D, fijarContorno, Rutinas, type Personaje3D } from './personajes3d';
import { RELLENO } from './personajes3d/armador';
import { Director, paredTapa, type TipoPlano } from './camara-cine';
import { momento } from './salas/comun';
import { horaLocal } from './salas/hora';

export type Marca = 'ultimo' | 'escuchando' | 'ausente' | null;
export type Figura = { id: string; nombre: string; agente: string | null; hoja: Hoja; marca: Marca; estado: Estado; yo: boolean };
export type EstadoEscena = { escena: Escena; figuras: Figura[]; globo: { id: string; texto: string } | null; finalizada: boolean };
export interface Escenario { actualizar(e: EstadoEscena): void; destruir(): void }
/** Isométrica (la de siempre), cinemática (dirige sola) o libre (perspectiva que el usuario orbita). */
export type VistaCamara = 'isometrica' | 'cinematica' | 'libre';
export const VISTAS_CAMARA: VistaCamara[] = ['isometrica', 'cinematica', 'libre'];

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
uniform float uProf, uCerca, uLejos, uPersp;
varying vec2 vUv;

// Profundidad en metros: la ortográfica ya es lineal; la de perspectiva, no.
float metros(float d) { return uPersp > 0.5 ? uCerca * uLejos / (uLejos - d * (uLejos - uCerca)) : uCerca + d * (uLejos - uCerca); }

${PALETA_GLSL}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec2 px = 1.0 / uRes;
  vec4 c = texture2D(tColor, vUv);
  float d = metros(texture2D(tDepth, vUv).r);
  vec3 n = texture2D(tNormal, vUv).rgb * 2.0 - 1.0;
  float prof = 0.0, nor = 0.0;
  vec2 ofs[4] = vec2[4](vec2(1, 0), vec2(-1, 0), vec2(0, 1), vec2(0, -1));
  for (int i = 0; i < 4; i++) {
    vec2 q = vUv + ofs[i] * px;
    float dv = metros(texture2D(tDepth, q).r);
    prof += max(dv - d, 0.0);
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

/** `corto`: lo que muestra la placa en el teléfono. `ancho` y `alto`: medida de la placa (0 = medir). `corrida`: cuánto sube para no pisar otra. */
type Personaje = { figura: Figura; lugar: Lugar | null; placa: HTMLElement; modelo: Personaje3D | null; corto: string; ancho: number; alto: number; abierta: boolean; corrida: number };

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
  private resolucion = { w: 1, h: 1, escala: 1, mitad: 1, crt: true };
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
  private arrastre: { id: number; x: number; y: number; mover: boolean } | null = null;
  private modo: VistaCamara = 'isometrica';
  /** Cámara de las vistas cinemática y libre. */
  private persp = new THREE.PerspectiveCamera(40, 1, 0.1, 40);
  private director = new Director();
  /** Vista libre: órbita alrededor de `mira`. */
  private libre = { az: Math.PI / 4, el: THREE.MathUtils.degToRad(31), dist: 12.5, mira: miraLibre(Math.PI / 4) };
  /** Distancia de la vista libre al entrar (100 %): la que encuadra la sala entera en el lienzo (ver `medir`). */
  private libreBase = 12.5;
  private llamadas = 0;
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
        uRes: { value: new THREE.Vector2() }, uProf: { value: 0.2 }, uCerca: { value: 0.1 }, uLejos: { value: 80 }, uPersp: { value: 0 },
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
    // Para revisar los planos desde un script (cara, muebles cortados): solo en la demo.
    if (/[?&]demo=1/.test(location.search)) Object.assign(window, { __escena: { THREE, escena: this } });
  }

  /** Cuadros por segundo de los últimos 2 s. */
  get fps() {
    const c = this.cuadros;
    return c.length > 1 ? Math.round(((c.length - 1) * 1000) / (c[c.length - 1] - c[0])) : 0;
  }

  get vista() { return ((this.giro % 4) + 4) % 4; }
  get modelos() { return [...this.personajes.values()].flatMap(p => (p.modelo ? [p.modelo] : [])); } // para el sonido de sus momentos

  /** Para revisar: fps, draw calls del último cuadro, el cuadro más largo de los últimos 2 s (ms) y el plano de la cinemática. */
  get rendimiento() {
    const c = this.cuadros;
    let peor = 0;
    for (let i = 1; i < c.length; i++) peor = Math.max(peor, c[i] - c[i - 1]);
    const cine = this.modo === 'cinematica';
    return { fps: this.fps, llamadas: this.llamadas, peor: Math.round(peor * 10) / 10, plano: cine ? this.director.plano?.clave ?? null : null, corte: cine ? Math.round(this.director.costo * 10) / 10 : null };
  }

  /**
   * Vista de cámara. La isométrica es la de siempre; la cinemática dirige sola (ver `camara-cine.ts`); la libre
   * se orbita arrastrando, se acerca con la rueda y se desplaza con Shift o el botón derecho.
   */
  get vistaCamara() { return this.modo; }
  set vistaCamara(v: VistaCamara) {
    if (v === this.modo) return;
    this.terminarArrastre();
    this.modo = v;
    this.lienzo.dataset.camara = v;
    if (v === 'libre') this.libre = { az: this.az, el: THREE.MathUtils.degToRad(CONFIG.elevacion), dist: this.libreBase, mira: miraLibre(this.az).add(new THREE.Vector3(this.pan.x, 0, this.pan.y)) };
    if (v === 'cinematica') this.nuevoDirector();
    this.cambioVista(this.zoom);
  }

  private get cam(): THREE.Camera { return this.modo === 'isometrica' ? this.camara : this.persp; }
  /** Acercamiento que muestra la interfaz: el zoom de la isométrica o, en la libre, la distancia. */
  private get zoom() { return this.modo === 'libre' ? this.libreBase / this.libre.dist : this.camara.zoom; }

  private nuevoDirector() {
    this.director = new Director();
    this.director.sala = this.sala;
    this.director.aspecto = this.persp.aspect;
  }

  private get crtActivo() { return this.crt && this.ajustesCRT.intensidad > 0; }
  /** Con el CRT la imagen es de 240 filas: pasado el 250 % solo se agrandan sus píxeles. */
  private get zoomMaximo() { return this.crtActivo ? 2.5 : 4; }

  configurarCRT(ajustes: AjustesCRT) {
    this.ajustesCRT = { ...ajustes };
    const activo = this.crtActivo;
    // Sin CRT el lienzo se dibuja a la resolución de la pantalla (ver `medir`): cambia el tamaño.
    if (activo !== this.resolucion.crt) { this.medir(); return; }
    aplicarCRT(this.crtMaterial, ajustes);
    const { w, h } = this.resolucion;
    if (this.camara.zoom > this.zoomMaximo) {
      this.camara.zoom = this.zoomMaximo;
      this.camara.updateProjectionMatrix();
      if (this.modo === 'isometrica') this.cambioVista(this.zoomMaximo);
    }
    const filas = activo ? Math.min(h, Math.round(ajustes.resolucion)) : h;
    const columnas = Math.max(1, Math.round(filas * w / h));
    this.rtPost.setSize(columnas, filas);
    this.crtMaterial.uniforms.uMediaResolution.value.set(columnas, filas);
    aplicarPaleta(this.post, ajustes.paleta, ajustes.dithering, ajustes.patronDither, activo);
  }

  acercar(factor: number, punto?: { x: number; y: number }) {
    if (this.modo === 'cinematica') return;
    if (this.modo === 'libre') {
      this.libre.dist = THREE.MathUtils.clamp(this.libre.dist / factor, 1.2, Math.max(18, this.libreBase * 1.4));
      this.cambioVista(this.zoom);
      return;
    }
    const rect = this.lienzo.getBoundingClientRect();
    const { x, y } = punto ?? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const antes = this.puntoSuelo(x, y);
    this.camara.zoom = THREE.MathUtils.clamp(this.camara.zoom * factor, 0.65, this.zoomMaximo);
    this.camara.updateProjectionMatrix();
    const despues = this.puntoSuelo(x, y);
    if (antes && despues) this.moverPan(antes.x - despues.x, antes.z - despues.z);
    this.colocarCamara();
    this.cambioVista(this.camara.zoom);
  }

  restablecerVista() {
    if (this.modo === 'cinematica') return;
    if (this.modo === 'libre') {
      this.libre = { az: Math.PI / 4, el: THREE.MathUtils.degToRad(CONFIG.elevacion), dist: this.libreBase, mira: miraLibre(Math.PI / 4) };
      this.cambioVista(1);
      return;
    }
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
      if (e.ctrlKey || e.metaKey || this.modo === 'cinematica') return; // la cinemática deja bajar la página
      e.preventDefault();
      const unidad = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
      this.acercar(Math.exp(-THREE.MathUtils.clamp(e.deltaY * unidad, -500, 500) * 0.0014), { x: e.clientX, y: e.clientY });
    }, { passive: false, signal });
    canvas.addEventListener('contextmenu', e => { if (this.modo === 'libre') e.preventDefault(); }, { signal });
    canvas.addEventListener('pointerdown', e => {
      // Libre: el botón izquierdo orbita y el derecho (o Shift) desplaza. Isométrica: arrastrar desplaza.
      const libre = this.modo === 'libre';
      if ((e.button !== 0 && !(libre && e.button === 2)) || !e.isPrimary || e.pointerType === 'touch' || this.modo === 'cinematica') return;
      e.preventDefault();
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      this.arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY, mover: !libre || e.button === 2 || e.shiftKey };
      canvas.classList.add('arrastrando');
    }, { signal });
    canvas.addEventListener('pointermove', e => {
      const a = this.arrastre;
      if (!a || a.id !== e.pointerId) return;
      if (!(e.buttons & 3)) { this.terminarArrastre(); return; }
      const dx = e.clientX - a.x, dy = e.clientY - a.y;
      if (this.modo === 'isometrica') this.desplazar(a.x, a.y, dx, dy);
      else if (a.mover || e.shiftKey) this.moverLibre(dx, dy);
      else this.orbitar(-dx * 0.008, dy * 0.006);
      a.x = e.clientX; a.y = e.clientY;
    }, { signal });
    for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(tipo, this.terminarArrastre, { signal });
    window.addEventListener('blur', this.terminarArrastre, { signal });
    canvas.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || this.modo === 'cinematica') return;
      const flecha = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key);
      if (e.key === '+' || e.key === '=') this.acercar(1.2);
      else if (e.key === '-') this.acercar(1 / 1.2);
      else if (e.key === 'Home' || e.key === '0') this.restablecerVista();
      else if (flecha >= 0 && this.modo === 'libre') this.orbitar([0.15, -0.15, 0, 0][flecha], [0, 0, 0.08, -0.08][flecha]);
      else if (flecha >= 0) {
        const rect = canvas.getBoundingClientRect();
        this.desplazar(rect.left + rect.width / 2, rect.top + rect.height / 2,
          e.key === 'ArrowLeft' ? 60 : e.key === 'ArrowRight' ? -60 : 0,
          e.key === 'ArrowUp' ? 60 : e.key === 'ArrowDown' ? -60 : 0);
      } else return;
      e.preventDefault();
    }, { signal });
  }

  private orbitar(daz: number, del: number) {
    const l = this.libre;
    l.az += daz;
    // Desde 18° para arriba: más bajo, al alejar la sala se ve de canto con medio cuadro negro.
    l.el = THREE.MathUtils.clamp(l.el + del, THREE.MathUtils.degToRad(18), THREE.MathUtils.degToRad(85));
  }

  /** Desplaza el punto de órbita sobre el piso, en la dirección del arrastre en pantalla. */
  private moverLibre(dx: number, dy: number) {
    const l = this.libre, k = l.dist * 0.0016, s = Math.sin(l.az), c = Math.cos(l.az);
    l.mira.x = THREE.MathUtils.clamp(l.mira.x - (c * dx + s * dy) * k, -5, 5);
    l.mira.z = THREE.MathUtils.clamp(l.mira.z - (-s * dx + c * dy) * k, -5, 5);
  }

  private colocarLibre() {
    const l = this.libre, c = this.persp;
    c.position.set(Math.sin(l.az) * Math.cos(l.el), Math.sin(l.el), Math.cos(l.az) * Math.cos(l.el)).multiplyScalar(l.dist).add(l.mira);
    c.lookAt(l.mira);
    Object.assign(c, { fov: 40, near: 0.05, far: 60 });
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  /** Solo en la isométrica: en las otras vistas la cámara no gira de a cuartos. */
  girar(dir: 1 | -1) {
    if (this.modo !== 'isometrica') return;
    this.giro += dir;
    if (!this.movimiento()) this.az = Math.PI / 4 + this.giro * (Math.PI / 2);
  }

  actualizar(e: EstadoEscena) {
    if (!this.sala || this.sala.escena !== e.escena) this.ponerSala(e.escena);
    if (this.estado?.finalizada !== e.finalizada) this.sala!.finalizar(e.finalizada);
    const vivos = new Set(e.figuras.map(f => f.id)), cortos = siglas(e.figuras.map(f => f.nombre));
    for (const [id, p] of this.personajes) if (!vivos.has(id)) { this.quitarPersonaje(p); this.personajes.delete(id); }
    e.figuras.forEach((f, i) => {
      let p = this.personajes.get(f.id);
      if (!p || p.figura.hoja !== f.hoja) {
        if (p) this.quitarPersonaje(p);
        p = this.crearPersonaje(f);
        this.personajes.set(f.id, p);
      }
      p.figura = f;
      p.corto = cortos[i];
      p.lugar = this.lugarPara(i);
      p.modelo?.sentar(p.lugar);
      this.pintarPlaca(p);
    });
    this.estado = e;
    const hablando = e.globo && this.personajes.get(e.globo.id);
    if (e.globo && hablando?.lugar) {
      // Se rearma solo si cambia quien habla o lo que dice: así el portrait no se reinicia con cada cambio de presencia.
      const clave = `${e.globo.id}|${e.globo.texto}`;
      if (this.globo.dataset.clave !== clave) {
        this.globo.dataset.clave = clave;
        this.globo.innerHTML = '';
        const quien = document.createElement('b');
        quien.textContent = hablando.figura.nombre;
        const texto = document.createElement('span');
        texto.textContent = e.globo.texto;
        const cuerpo = document.createElement('div');
        cuerpo.append(quien, texto);
        // Portrait al estilo de un diálogo: el sprite de frente con la animación «habla».
        const retrato = tieneSprite(hablando.figura.hoja) ? lienzoVivo(hablando.figura.hoja, 64, 'retrato') : null;
        this.globo.classList.toggle('con-retrato', !!retrato);
        this.globo.append(...(retrato ? [retrato, cuerpo] : [cuerpo]));
      }
      this.globo.dataset.id = e.globo.id;
      this.globo.classList.add('visible');
    } else { this.globo.classList.remove('visible'); delete this.globo.dataset.clave; }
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
    this.nuevoDirector();
  }

  private crearPersonaje(f: Figura): Personaje {
    const placa = document.createElement('div');
    // Sin cuerpo todavía (el modelo se arma aparte): la placa no flota sola, aparece con un fundido cuando él llega.
    placa.className = 'placa sin-cuerpo';
    this.capa.append(placa);
    const semilla = [...f.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
    const p: Personaje = { figura: f, lugar: null, placa, modelo: null, corto: '', ancho: 0, alto: 0, abierta: false, corrida: 0 };
    crearPersonaje3D(f.hoja.id, semilla).then(m => {
      if (this.destruida || this.personajes.get(f.id) !== p) { m.liberar(); return; }
      p.modelo = m;
      this.mundo.add(m.grupo);
      m.sentar(p.lugar);
    }).catch(error => {
      if (this.destruida || this.personajes.get(f.id) !== p) return;
      placa.textContent = `${f.nombre} · character unavailable`;
      placa.dataset.fallo = ''; // sin cuerpo para siempre: la placa avisa
      console.error(error);
    });
    return p;
  }

  private pintarPlaca(p: Personaje) {
    const f = p.figura, clave = `${f.nombre}|${p.corto}|${f.marca}|${f.agente}|${f.yo}`;
    if (p.placa.dataset.clave === clave) return;
    p.placa.dataset.clave = clave;
    p.ancho = 0;
    p.placa.dataset.marca = f.marca ?? '';
    // Mi placa: la portada y la sala la resaltan desde CSS.
    if (f.yo) p.placa.dataset.yo = 'true';
    else delete p.placa.dataset.yo;
    p.placa.innerHTML = '';
    if (f.agente) p.placa.append(insignia(f.agente));
    const n = document.createElement('span');
    n.className = 'nombre';
    n.textContent = corto(f.nombre);
    n.dataset.corto = p.corto;
    p.placa.append(n);
    if (f.marca) p.placa.insertAdjacentHTML('beforeend', `<svg class="ic" aria-hidden="true"><use href="#i-${f.marca}"/></svg>`);
  }

  private medir() {
    const caja = this.marco.parentElement!;
    const controles = caja.querySelector<HTMLElement>('.controles');
    const reserva = controles && window.innerWidth <= 700 ? controles.offsetHeight + 14 : 0;
    const alto = Math.max(64, caja.clientHeight - reserva);
    // Con CRT la imagen final es de 240 filas: 1,5 millones de píxeles sobran. Sin CRT y en calidad alta, hasta la
    // resolución real de la pantalla (4 millones: 2560 × 1440 a 1×), para que no se vea blanda.
    const crt = this.crtActivo, nitida = !crt && !this.calidad.baja;
    const dpr = Math.min(window.devicePixelRatio || 1, nitida ? 2 : 1.5, Math.sqrt((nitida ? 4_000_000 : 1_500_000) / Math.max(1, caja.clientWidth * alto)));
    const w = Math.max(64, Math.round(caja.clientWidth * dpr));
    const h = Math.max(64, Math.round(alto * dpr));
    this.resolucion = { ...this.resolucion, w, h, escala: dpr, crt };
    this.renderer.setSize(w, h, false);
    this.rtColor.setSize(w, h);
    this.rtNormal.setSize(w, h);
    this.crtMaterial.uniforms.resolution.value.set(w, h);
    this.crtMaterial.uniforms.uDisplayScale.value = dpr;
    this.configurarCRT(this.ajustesCRT);
    this.post.uniforms.uRes.value.set(w, h);
    this.marco.style.width = `${w / dpr}px`;
    this.marco.style.height = `${h / dpr}px`;
    for (const p of this.personajes.values()) p.ancho = 0; // el teléfono cambia el tamaño de las placas
    const e = THREE.MathUtils.degToRad(CONFIG.elevacion);
    const R = 5.22 * Math.SQRT2;
    const altoNecesario = (3.5 * Math.cos(e) + 2 * R * Math.sin(e)) / 2 * 1.06;
    this.resolucion.mitad = Math.max(altoNecesario, (R * 1.04) / (w / h));
    Object.assign(this.camara, { left: -this.resolucion.mitad * w / h, right: this.resolucion.mitad * w / h, top: this.resolucion.mitad, bottom: -this.resolucion.mitad, near: 0.1, far: 80 });
    this.camara.updateProjectionMatrix();
    this.persp.aspect = this.director.aspecto = w / h;
    // Vista libre: si sigue al 100 %, se reencuadra con el lienzo nuevo (el teléfono es más angosto).
    const base = this.libreBase;
    this.libreBase = encuadreLibre(w / h);
    if (Math.abs(this.libre.dist - base) < 1e-3) this.libre.dist = this.libreBase;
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
    if (this.modo === 'isometrica') this.colocarCamara();
    else if (this.modo === 'libre') this.colocarLibre();

    // Con alguien caminando, la sombra lo sigue más seguido.
    if (t - this.ultimaSombra > (this.rutinas?.dePie ? 0.1 : 0.5)) { this.renderer.shadowMap.needsUpdate = true; this.ultimaSombra = t; }
    this.sala.animar(t, mov, this.calidad.baja);
    this.animarPersonajes(t, dt, mov);
    if (this.modo === 'cinematica') {
      const sujetos = [...this.personajes.values()].flatMap(p => (p.modelo && p.lugar ? [{ id: p.figura.id, modelo: p.modelo, habla: p.figura.estado === 'habla' }] : []));
      this.director.cuadro(this.persp, sujetos, { par: this.rutinas?.par ?? null, grupo: this.rutinas?.grupo ?? [], reaccionan: this.rutinas?.reaccionan ?? [] }, t, dt, mov);
    }
    this.bajarParedes(dt, mov);
    // Relleno de noche solo en los personajes (ver `RELLENO` en el armador): la sala sigue a oscuras, ellos se leen.
    RELLENO.value = RELLENO_NOCHE * momento(horaLocal()).noche * (this.estado?.finalizada ? 0.6 : 1);
    animarCRT(this.crtMaterial, t, mov, this.crt, this.ajustesCRT);
    this.render();
    this.calor?.esconder();
    this.ubicarCapa(dt, mov);
  }

  /**
   * Bajan las paredes que tapan. Isométrica: las del lado de la cámara. Perspectiva: aquellas de las que la cámara
   * está cerca o del otro lado (desde adentro, las de atrás no se ven). En la cinemática bajan de golpe: tras un
   * corte no se ve la pared bajando.
   */
  private bajarParedes(dt: number, mov: boolean) {
    const iso = this.modo === 'isometrica', c = this.cam.position;
    const haciaCam = new THREE.Vector2(Math.sin(this.az), Math.cos(this.az));
    const anima = mov && this.modo !== 'cinematica';
    for (const p of this.sala!.paredes) {
      const tapa = iso ? p.normal.x * haciaCam.x + p.normal.z * haciaCam.y > 0.2 : paredTapa(p.normal, c);
      const objetivo = tapa ? 0.08 : 1;
      if (p.baja !== objetivo) this.renderer.shadowMap.needsUpdate = true;
      p.baja = anima ? p.baja + (objetivo - p.baja) * Math.min(1, dt * 9) : objetivo;
      if (Math.abs(p.baja - objetivo) < 0.002) p.baja = objetivo;
      p.grupo.scale.y = p.baja;
      p.grupo.children.forEach((c, i) => { if (i > 1) c.visible = p.baja > 0.92; });
    }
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
    const cambia = this.calidad.baja !== baja;
    this.calidad.baja = baja;
    if (cambia && !this.crtActivo) this.medir(); // sin CRT, la calidad baja también baja la resolución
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
    const r = this.renderer, cam = this.cam, u = this.post.uniforms;
    // Contorno 3D: un píxel de la imagen final (240 filas con Soft CRT). En perspectiva depende de la distancia.
    if (cam instanceof THREE.OrthographicCamera) fijarContorno((cam.top - cam.bottom) / cam.zoom / this.rtPost.height);
    else {
      const p = this.persp, porMetro = 2 * Math.tan(THREE.MathUtils.degToRad(p.fov) / 2) / this.rtPost.height;
      fijarContorno(porMetro * (this.modo === 'libre' ? this.libre.dist : this.director.foco), porMetro);
    }
    const c = cam as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    u.uCerca.value = c.near; u.uLejos.value = c.far; u.uPersp.value = c === this.persp ? 1 : 0;
    r.info.autoReset = false;
    r.info.reset();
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
    // Las matrices ya quedaron al día en el pase de color: recorrer la escena otra vez es el mayor gasto del cuadro.
    this.mundo.matrixWorldAutoUpdate = false;
    r.render(this.mundo, cam);
    this.mundo.matrixWorldAutoUpdate = true;
    this.mundo.overrideMaterial = null;
    cam.layers.enableAll();
    this.mundo.background = fondo;

    r.setRenderTarget(this.rtPost);
    r.render(this.postEscena, this.postCamara);
    r.setRenderTarget(null);
    r.render(this.crtEscena, this.postCamara);
    this.llamadas = r.info.render.calls;
  }

  private ubicarCapa(dt: number, mov: boolean) {
    const { w, h, escala } = this.resolucion, paso = 1 / escala, W = w * paso, H = h * paso;
    const v = new THREE.Vector3(), q = new THREE.Vector3(), cam = this.cam;
    /** Punto del mundo a píxel de la capa; null si queda detrás de la cámara. */
    const enPantalla = (punto: THREE.Vector3): [number, number] | null => {
      v.copy(punto).project(cam);
      if (v.z > 1) return null;
      if (this.crt) {
        // Invert Shader Boss's curve() so DOM labels follow the glass projection.
        const x = v.x, y = v.y, k = this.crtMaterial.uniforms.uCrtWarp.value * 0.1;
        for (let i = 0; i < 3; i++) {
          v.x = x / (1 + v.y * v.y * k);
          v.y = y / (1 + v.x * v.x * k);
        }
      }
      return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
    };
    const plano = this.modo === 'cinematica' ? this.director.plano : null;
    // Fuera de los planos generales, solo las placas de quienes se encuadran.
    const enPlano = plano && plano.tipo !== 'general' && plano.tipo !== 'entrada' ? plano.quienes : null;
    // Planos cercanos de una persona: el globo al costado de su cara para no taparla.
    const cerca = plano && CERCANOS.includes(plano.tipo) ? plano.quienes[0] : null;
    const habla = this.globo.classList.contains('visible') ? this.globo.dataset.id : null;
    // Se mide visible y sin modo subtítulo: oculto ([hidden] es display: none) mediría 0 y no se acomodaría al cuadro.
    delete this.globo.dataset.suelto;
    this.globo.hidden = false;
    const ancho = habla ? this.globo.offsetWidth : 0, alto = habla ? this.globo.offsetHeight : 0;
    this.globo.hidden = true;
    this.capa.classList.toggle('con-globo', !!habla);
    const placas: { p: Personaje; x: number; y: number; abajo: number }[] = [];
    for (const p of this.personajes.values()) {
      if (!p.lugar) { p.placa.hidden = true; continue; }
      p.placa.classList.toggle('sin-cuerpo', !p.modelo && !('fallo' in p.placa.dataset));
      if (p.modelo) p.modelo.cima(q);
      else q.set(0, 0.72, 0).add(p.lugar.pos); // todavía armándose: sobre el asiento
      const s = enPantalla(q);
      const fuera = !s || s[0] < 0 || s[0] > W || s[1] < 0 || s[1] > H;
      p.placa.hidden = fuera || (enPlano !== null && !enPlano.includes(p.modelo!));
      p.placa.classList.toggle('callada', p.figura.id === habla);
      if (s) placas.push({ p, x: s[0], y: s[1] - 4, abajo: s[1] - 4 });
      if (p.figura.id !== habla) continue;
      const cara = cerca && p.modelo === cerca ? enPantalla(q.setY(q.y - 0.16)) : null;
      let x: number, y: number, cola: number;
      // Al costado de la cara, del lado con más aire (la cola apunta a la cabeza); si no, arriba de la cabeza; si
      // tampoco entra (plano cercano, cabeza contra el borde de arriba, fuera de cuadro o un teléfono), abajo como
      // un subtítulo: nunca cortado ni tapando media escena.
      const radio = cara && s ? Math.max(14, Math.abs(cara[1] - s[1]) * 1.4) : 0;
      const lado = cara && cara[0] < W / 2 ? 1 : -1, lados = cara ? [lado, -lado].map(l => cara[0] + l * (radio + 10 + ancho / 2)) : [];
      const costado = cara && cara[1] > 0 && cara[1] < H ? lados.find(gx => gx >= ancho / 2 + 6 && gx <= W - ancho / 2 - 6) : undefined;
      if (costado !== undefined && W >= ANCHO_SUBTITULO) {
        x = costado;
        y = THREE.MathUtils.clamp(cara![1] - radio * 0.3, alto + 6, H - 6);
        cola = THREE.MathUtils.clamp(cara![0] - x, -ancho / 2 + 14, ancho / 2 - 14);
      } else if (!fuera && s![1] - 8 >= alto + 6 && W >= ANCHO_SUBTITULO) {
        x = Math.min(W - ancho / 2 - 6, Math.max(ancho / 2 + 6, s![0]));
        y = s![1] - 8; cola = s![0] - x;
      } else {
        this.globo.dataset.suelto = '';
        x = W / 2; y = H - 8 - this.pie(); cola = 0;
      }
      this.globo.hidden = false;
      this.globo.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      this.globo.style.setProperty('--cola', `${cola}px`);
    }
    // Placas que se tocan (un grupo junto al metegol): la de más arriba en pantalla sube hasta no pisar a la otra.
    const visibles = placas.filter(({ p }) => !p.placa.hidden && p.figura.id !== habla && !p.placa.classList.contains('sin-cuerpo')).sort((a, b) => b.y - a.y);
    for (let i = 0; i < visibles.length; i++) {
      const a = visibles[i], abierta = a.p.placa.classList.contains('abierta');
      if (abierta !== a.p.abierta) { a.p.abierta = abierta; a.p.ancho = 0; }
      if (!a.p.ancho) { a.p.ancho = a.p.placa.offsetWidth; a.p.alto = a.p.placa.offsetHeight; }
      const { ancho: wa, alto: ha } = a.p;
      for (let vuelta = 0; vuelta < 2 * i; vuelta++) {
        const tapa = visibles.slice(0, i).find(b => Math.abs(a.x - b.x) < (wa + b.p.ancho) / 2 + 2 && a.abajo > b.abajo - b.p.alto - 1 && a.abajo - ha < b.abajo + 1);
        if (!tapa) break;
        // Si subir la saca del cuadro por arriba (el teléfono), va al costado de la otra, del lado en que estaba.
        if (tapa.abajo - tapa.p.alto - 2 - ha >= 0) a.abajo = tapa.abajo - tapa.p.alto - 2;
        else a.x = THREE.MathUtils.clamp(tapa.x + (a.x >= tapa.x ? 1 : -1) * ((tapa.p.ancho + wa) / 2 + 3), wa / 2, W - wa / 2);
      }
    }
    for (const { p, x, y, abajo } of placas) {
      p.corrida = mov ? p.corrida + (abajo - y - p.corrida) * Math.min(1, dt * 12) : abajo - y;
      p.placa.style.transform = `translate(${x}px, ${y + p.corrida}px) translate(-50%, -100%)`;
    }
  }

  /** Lo que tapan abajo del lienzo el selector de escena y los controles (en px de la capa): el subtítulo va encima. */
  private pie() {
    const m = this.marco.getBoundingClientRect();
    let pie = 0;
    for (const el of this.marco.parentElement!.querySelectorAll<HTMLElement>('.elegir-escena, .controles > *')) {
      const r = el.getBoundingClientRect();
      if (r.height && r.top < m.bottom && r.bottom > m.top + m.height / 2 && r.right > m.left + m.width * 0.2 && r.left < m.right - m.width * 0.2) pie = Math.max(pie, m.bottom - r.top);
    }
    return pie;
  }
}

/** Planos cercanos de la cinemática. */
const CERCANOS: TipoPlano[] = ['habla', 'primer', 'hombro', 'reaccion', 'retrato'];
/**
 * Centro de la órbita de la vista libre al entrar: 1,4 m hacia la cámara desde el centro de la sala. En perspectiva,
 * la esquina de adelante del piso baja más de lo que sube la de atrás; así el piso queda centrado en el cuadro.
 */
const miraLibre = (az: number) => new THREE.Vector3(Math.sin(az) * 1.4, 0.6, Math.cos(az) * 1.4);

/**
 * Distancia de la vista libre al entrar (campo de 40°, 31° de elevación, en diagonal): la más cercana a la que entran
 * en el cuadro el piso entero de la sala de 10 × 10 y la esquina de atrás hasta 2,4 m de alto.
 */
function encuadreLibre(aspecto: number) {
  const c = new THREE.PerspectiveCamera(40, aspecto, 0.1, 80), e = THREE.MathUtils.degToRad(CONFIG.elevacion), mira = miraLibre(Math.PI / 4);
  const esquinas = [...[-5, 5].flatMap(x => [-5, 5].map(z => new THREE.Vector3(x, 0, z))), new THREE.Vector3(-5, 2.4, -5)], v = new THREE.Vector3();
  let cerca = 3, lejos = 30;
  for (let i = 0; i < 18; i++) {
    const d = (cerca + lejos) / 2;
    c.position.set(Math.sin(Math.PI / 4) * Math.cos(e), Math.sin(e), Math.cos(Math.PI / 4) * Math.cos(e)).multiplyScalar(d).add(mira);
    c.lookAt(mira);
    c.updateMatrixWorld();
    if (esquinas.every(p => { v.copy(p).project(c); return Math.abs(v.x) <= 0.97 && Math.abs(v.y) <= 0.97; })) lejos = d; else cerca = d;
  }
  return lejos;
}

const corto = (n: string) => n.length > 14 ? n.slice(0, 13) + '…' : n;

/** Ancho de lienzo (px) debajo del cual el globo va siempre abajo, como subtítulo: en el teléfono taparía media escena. */
const ANCHO_SUBTITULO = 560;
/** Relleno de los personajes a la noche cerrada, en fracción de su color (de día, 0). */
const RELLENO_NOCHE = 0.5;

/**
 * Lo que muestran las placas en el teléfono: la inicial, o dos letras cuando se repite («Lucía» y «Lucía’s Claude»
 * pasan a «Lu» y «LC»): las dos primeras letras de un nombre de una palabra; si no, la inicial de la primera y la última.
 */
function siglas(nombres: string[]) {
  const inicial = (n: string) => ([...n.trim()][0] ?? '?').toUpperCase();
  const veces = new Map<string, number>();
  for (const n of nombres) veces.set(inicial(n), (veces.get(inicial(n)) ?? 0) + 1);
  return nombres.map(n => {
    if (veces.get(inicial(n)) === 1) return inicial(n);
    const palabras = n.trim().split(/\s+/);
    return palabras.length > 1 ? inicial(palabras[0]) + inicial(palabras[palabras.length - 1]) : [...n.trim()].slice(0, 2).join('');
  });
}
