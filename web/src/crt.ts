import * as THREE from 'three';
import { CRTShader } from './crt-shader-boss';
import { CRT_INICIAL, type AjustesCRT } from './ajustes-crt';

export { CRTShader } from './crt-shader-boss';

// The complete Shader Boss pass consumes one opaque, nearest-filtered low-resolution
// picture. Output resolution and media dimensions belong to the renderer.
export function crearMaterialCRT(textura: THREE.Texture) {
  const uniforms: Record<string, THREE.IUniform> = THREE.UniformsUtils.clone(CRTShader.uniforms);
  uniforms.tDiffuse.value = textura;
  uniforms.uDisplayScale = { value: 1 };
  uniforms.maskScaleLock.value = 1;
  uniforms.macroZoom.value = 1;
  uniforms.uCrtPowerTransition.value = 1;
  uniforms.uCrtPowerWarmup.value = 1;
  uniforms.uCrtPowerDirection.value = 0;
  uniforms.uCrtPowerFlash.value = 0;
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: CRTShader.vertexShader, fragmentShader: CRTShader.fragmentShader,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  aplicarCRT(material, CRT_INICIAL);
  return material;
}

const MAPEO_CRT: Partial<Record<keyof AjustesCRT, string>> = {
  opacidad: "uCrtOpacity",
  brillo: "uCrtBrightness",
  contraste: "uCrtContrast",
  saturacion: "uCrtSaturation",
  tipoMascara: "maskType",
  fuerzaMascara: "maskStrength",
  mascara: "uCrtMask",
  lineas: "uCrtScanline",
  espaciadoLineas: "scanlineSpacing",
  radioHaz: "beamRadius",
  caidaHaz: "beamFalloff",
  expansionHaz: "beamSpread",
  exposicionHaz: "beamExposure",
  frecuenciaHaz: "scanRate",
  persistencia: "uCrtPhosphorPersistence",
  curvatura: "uCrtWarp",
  vineta: "uCrtVignette",
  color: "uCrtChromaticAberration",
  resplandor: "uCrtHalation",
  emision: "uCrtEmissionStrength",
  suavidadBorde: "edgeSoftness",
  ruido: "uCrtNoise",
  parpadeo: "uCrtFlicker",
  temblor: "uCrtJitter",
  arrastreColor: "uCrtDotCrawl",
  velocidad: "motionSpeed",
  fase: "motionPhase",
  semilla: "motionSeed",
  barrido: "beamRoll",
  respiracion: "phosphorBreath",
  velocidadLineas: "scanlineSpeed",
  estela: "phosphorMotionBlur",
  anchoRanura: "slotWidth",
  radioPunto: "dotRadius",
  matrizNegra: "blackMatrix",
  negroEntreFosforos: "maskNegativeSpaceBlackness",
  separacion: "maskGap",
  suavidadPunto: "dotSoftness",
  rellenoX: "slotDutyX",
  rellenoY: "slotDutyY",
  suavizadoFosforo: "phosphorFeather",
  tinteFosforo: "phosphorTint",
  redondez: "phosphorRoundness",
  aspecto: "phosphorAspect",
  convergencia: "convergence",
  enfoque: "beamFocus",
  cable: "supportWire",
  grano: "phosphorGrain",
  faseTriada: "triadPhase",
  desfaseFilas: "columnBrickShift",
  moire: "moireStrength",
  colorMoire: "moireChroma",
  suavidadMoire: "moireFeather",
  umbralMoire: "moireThreshold",
};

export function aplicarCRT(material: THREE.ShaderMaterial, a: AjustesCRT) {
  const u = material.uniforms;
  for (const [clave, uniforme] of Object.entries(MAPEO_CRT)) {
    u[uniforme].value = a[clave as keyof AjustesCRT];
  }
  const dpr = Math.max(0.0001, Number(u.uDisplayScale.value));
  u.maskPitch.value = a.tamanoMascara * dpr;
  u.scanlineSpacing.value = a.espaciadoLineas / dpr;
  // Overall strength scales the tube effects without ever mixing in an HD source.
  for (const nombre of ['uCrtWarp', 'uCrtScanline', 'uCrtMask', 'uCrtNoise', 'uCrtVignette', 'uCrtChromaticAberration', 'uCrtPhosphorPersistence', 'uCrtFlicker', 'uCrtJitter', 'uCrtHalation', 'uCrtDotCrawl', 'uCrtEmissionStrength', 'moireStrength']) {
    u[nombre].value *= a.intensidad;
  }
  u.uCrtBrightness.value = 1 + (a.brillo - 1) * a.intensidad;
  u.uCrtContrast.value = 1 + (a.contraste - 1) * a.intensidad;
  u.uCrtSaturation.value = 1 + (a.saturacion - 1) * a.intensidad;
}

export function animarCRT(material: THREE.ShaderMaterial, tiempo: number, movimiento: boolean, activo: boolean, a: AjustesCRT) {
  const u = material.uniforms;
  u.uCrtEffect.value = activo && a.intensidad > 0 ? 1 : 0;
  u.time.value = movimiento ? tiempo : 0;
  u.motionEnabled.value = movimiento ? 1 : 0;
}
