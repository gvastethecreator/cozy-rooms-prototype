import * as THREE from 'three';
import { CRTShader } from './crt-shader-boss';
import { INITIAL_CRT, type CrtSettings } from './crt-settings';

export { CRTShader } from './crt-shader-boss';

// The complete Shader Boss pass consumes one opaque, nearest-filtered low-resolution
// picture. Output resolution and media dimensions belong to the renderer.
export function createCrtMaterial(texture: THREE.Texture) {
  const uniforms: Record<string, THREE.IUniform> = THREE.UniformsUtils.clone(CRTShader.uniforms);
  uniforms.tDiffuse.value = texture;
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
  applyCRT(material, INITIAL_CRT);
  return material;
}

const CRT_MAPPING: Partial<Record<keyof CrtSettings, string>> = {
  opacity: "uCrtOpacity",
  shine: "uCrtBrightness",
  contrast: "uCrtContrast",
  saturation: "uCrtSaturation",
  maskType: "maskType",
  maskStrength: "maskStrength",
  mask: "uCrtMask",
  lines: "uCrtScanline",
  lineSpacing: "scanlineSpacing",
  beamRadius: "beamRadius",
  beamFalloff: "beamFalloff",
  beamExpansion: "beamSpread",
  beamExposure: "beamExposure",
  beamFrequency: "scanRate",
  persistence: "uCrtPhosphorPersistence",
  curvature: "uCrtWarp",
  vignette: "uCrtVignette",
  color: "uCrtChromaticAberration",
  glow: "uCrtHalation",
  emission: "uCrtEmissionStrength",
  edgeSoftness: "edgeSoftness",
  noise: "uCrtNoise",
  blink: "uCrtFlicker",
  tremble: "uCrtJitter",
  dragColor: "uCrtDotCrawl",
  speed: "motionSpeed",
  phase: "motionPhase",
  seed: "motionSeed",
  sweep: "beamRoll",
  breathing: "phosphorBreath",
  lineSpeed: "scanlineSpeed",
  trail: "phosphorMotionBlur",
  slotWidth: "slotWidth",
  pointRadius: "dotRadius",
  blackMatrix: "blackMatrix",
  blackBetweenPhosphors: "maskNegativeSpaceBlackness",
  separation: "maskGap",
  pointSoftness: "dotSoftness",
  fillX: "slotDutyX",
  fillY: "slotDutyY",
  phosphorSmoothing: "phosphorFeather",
  phosphorTint: "phosphorTint",
  roundness: "phosphorRoundness",
  appearance: "phosphorAspect",
  convergence: "convergence",
  focus: "beamFocus",
  cable: "supportWire",
  grain: "phosphorGrain",
  triadPhase: "triadPhase",
  rowsOffset: "columnBrickShift",
  moire: "moireStrength",
  colorMoire: "moireChroma",
  moireSoftness: "moireFeather",
  moireThreshold: "moireThreshold",
};

export function applyCRT(material: THREE.ShaderMaterial, a: CrtSettings) {
  const u = material.uniforms;
  for (const [key, uniform] of Object.entries(CRT_MAPPING)) {
    u[uniform].value = a[key as keyof CrtSettings];
  }
  const dpr = Math.max(0.0001, Number(u.uDisplayScale.value));
  u.maskPitch.value = a.maskSize * dpr;
  u.scanlineSpacing.value = a.lineSpacing / dpr;
  // Overall strength scales the tube effects without ever mixing in an HD source.
  for (const name of ['uCrtWarp', 'uCrtScanline', 'uCrtMask', 'uCrtNoise', 'uCrtVignette', 'uCrtChromaticAberration', 'uCrtPhosphorPersistence', 'uCrtFlicker', 'uCrtJitter', 'uCrtHalation', 'uCrtDotCrawl', 'uCrtEmissionStrength', 'moireStrength']) {
    u[name].value *= a.intensity;
  }
  u.uCrtBrightness.value = 1 + (a.shine - 1) * a.intensity;
  u.uCrtContrast.value = 1 + (a.contrast - 1) * a.intensity;
  u.uCrtSaturation.value = 1 + (a.saturation - 1) * a.intensity;
}

export function animateCRT(material: THREE.ShaderMaterial, time: number, movement: boolean, active: boolean, a: CrtSettings) {
  const u = material.uniforms;
  u.uCrtEffect.value = active && a.intensity > 0 ? 1 : 0;
  u.time.value = movement ? time : 0;
  u.motionEnabled.value = movement ? 1 : 0;
}
