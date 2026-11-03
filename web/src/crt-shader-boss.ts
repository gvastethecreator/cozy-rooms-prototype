// Vendored from Shader Boss: src/utils/shaders/CRT/CRTShader.ts.
// Integration changes: local color-transfer import, corrected YIQ inverse, opaque output.
// Keep the complete tube, signal, phosphor, motion, and power calculations together.
import * as THREE from "three";
import { COLOR_TRANSFER_GLSL } from "./color-transfer";

export const CRTShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0.0 },
    resolution: { value: new THREE.Vector2() },

    // Parameters mapped from existing UI
    uCrtEffect: { value: 0 },
    uCrtWarp: { value: 0.0 },
    uCrtScanline: { value: 0.0 },
    uCrtMask: { value: 0.0 },
    uCrtNoise: { value: 0.0 },
    uCrtVignette: { value: 0.0 },
    uCrtChromaticAberration: { value: 0.0 },
    uCrtOpacity: { value: 1.0 },
    uCrtBrightness: { value: 1.0 },
    uCrtContrast: { value: 1.0 },
    uCrtSaturation: { value: 1.0 },
    uCrtPhosphorPersistence: { value: 0.0 },
    uCrtFlicker: { value: 0.0 },
    uCrtJitter: { value: 0.0 },
    uCrtHalation: { value: 0.3 },
    uCrtDotCrawl: { value: 0.35 },
    uCrtEmissionStrength: { value: 0.0 },
    uCrtPowerTransition: { value: 1.0 },
    uCrtPowerWarmup: { value: 1.0 },
    uCrtPowerDirection: { value: 0.0 },
    uCrtPowerFlash: { value: 0.0 },
    motionEnabled: { value: 1.0 },
    motionSpeed: { value: 1.0 },
    motionPhase: { value: 0.0 },
    motionSeed: { value: 23.0 },
    beamRoll: { value: 0.42 },
    phosphorBreath: { value: 0.12 },

    // Transform parameters for synchronization
    uMediaResolution: { value: new THREE.Vector2(64, 64) },
    uOffset: { value: new THREE.Vector2(0, 0) },
    uScale: { value: 1.0 },

    // Advanced parameters
    maskType: { value: 0 }, // See CRT_MASK_TYPES in crtMaskTypes.ts
    maskScaleLock: { value: 0 },
    maskNegativeSpaceBlackness: { value: 0.0 },
    maskGap: { value: 0.15 },
    dotRadius: { value: 1.0 },
    slotWidth: { value: 1.0 },
    maskStrength: { value: 0.8 },
    scanlineSpacing: { value: 1.0 },
    scanlineSpeed: { value: 1.0 },
    phosphorMotionBlur: { value: 0.5 },
    beamRadius: { value: 0.8 },
    beamFalloff: { value: 1.6 },
    beamSpread: { value: 1.3 },
    scanRate: { value: 59.94 },
    beamExposure: { value: 1.35 },
    dotSoftness: { value: 0.0 },
    slotDutyX: { value: 0.68 },
    slotDutyY: { value: 0.74 },
    phosphorFeather: { value: 0.08 },
    phosphorTint: { value: 0.08 },
    maskPitch: { value: 1.6 },
    macroZoom: { value: 1.0 },
    blackMatrix: { value: 0.72 },
    phosphorRoundness: { value: 0.76 },
    phosphorAspect: { value: 1.35 },
    convergence: { value: 0.06 },
    beamFocus: { value: 0.82 },
    supportWire: { value: 0.12 },
    phosphorGrain: { value: 0.08 },
    moireStrength: { value: 0.0 },
    moireChroma: { value: 0.0 },
    moireFeather: { value: 0.35 },
    moireThreshold: { value: 0.55 },
    maskStartLOD: { value: 0.0 },
    maskEndLOD: { value: 1.0 },
    exponent: { value: 2.0 },
    edgeSoftness: { value: 0.1 },
    triadPhase: { value: 0.0 },
    columnBrickShift: { value: 0.5 },
  },

  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: `
    ${COLOR_TRANSFER_GLSL}
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform vec2 resolution;

    uniform float uCrtEffect;
    uniform float uCrtWarp;
    uniform float uCrtScanline;
    uniform float uCrtMask;
    uniform float uCrtNoise;
    uniform float uCrtVignette;
    uniform float uCrtChromaticAberration;
    uniform float uCrtOpacity;
    uniform float uCrtBrightness;
    uniform float uCrtContrast;
    uniform float uCrtSaturation;
    uniform float uCrtPhosphorPersistence;
    uniform float uCrtFlicker;
    uniform float uCrtJitter;
    uniform float uCrtHalation;
    uniform float uCrtDotCrawl;
    uniform float uCrtEmissionStrength;
    uniform float uCrtPowerTransition;
    uniform float uCrtPowerWarmup;
    uniform float uCrtPowerDirection;
    uniform float uCrtPowerFlash;
    uniform float motionEnabled;
    uniform float motionSpeed;
    uniform float motionPhase;
    uniform float motionSeed;
    uniform float beamRoll;
    uniform float phosphorBreath;

    uniform vec2 uMediaResolution;
    uniform vec2 uOffset;
    uniform float uScale;

    uniform float maskType;
    uniform float maskScaleLock;
    uniform float maskNegativeSpaceBlackness;
    uniform float maskGap;
    uniform float dotRadius;
    uniform float slotWidth;
    uniform float maskStrength;
    uniform float scanlineSpacing;
    uniform float scanlineSpeed;
    uniform float phosphorMotionBlur;
    uniform float beamRadius;
    uniform float beamFalloff;
    uniform float beamSpread;
    uniform float scanRate;
    uniform float beamExposure;
    uniform float dotSoftness;
    uniform float slotDutyX;
    uniform float slotDutyY;
    uniform float phosphorFeather;
    uniform float phosphorTint;
    uniform float maskPitch;
    uniform float macroZoom;
    uniform float blackMatrix;
    uniform float phosphorRoundness;
    uniform float phosphorAspect;
    uniform float convergence;
    uniform float beamFocus;
    uniform float supportWire;
    uniform float phosphorGrain;
    uniform float moireStrength;
    uniform float moireChroma;
    uniform float moireFeather;
    uniform float moireThreshold;
    uniform float maskStartLOD;
    uniform float maskEndLOD;
    uniform float exponent;
    uniform float edgeSoftness;
    uniform float triadPhase;
    uniform float columnBrickShift;

    varying vec2 vUv;

    // DECODE NTSC AND CRT EFFECTS
    const float XRES = 54.0 * 8.0;
    const float YRES = 33.0 * 8.0;

    #define BLUR 0.3
    #define BLURSIZE 0.2
    #define CHROMABLUR 0.7
    #define CHROMASIZE 6.0
    #define CROSSTALK 0.1
    #define SCANFLICKER 0.33
    #define INTERFERENCE1 1.0
    #define INTERFERENCE2 0.001

    const float vignetteRounding = 160.0;

    #define PI 3.14159265
    #define CHROMA_MOD_FREQ (0.4 * PI)

    // Curvature effect (more realistic than simple fisheye)
    vec2 curve(vec2 uv, float warp) {
        if (warp <= 0.0) return uv;
        uv = (uv - 0.5) * 2.0;
        uv *= vec2(1.0 + (uv.y * uv.y) * warp * 0.1, 1.0 + (uv.x * uv.x) * warp * 0.1);
        uv = (uv / 2.0) + 0.5;
        return uv;
    }

    // Rounded corners
    float roundedCorners(vec2 uv, float warp, float softness) {
        if (warp <= 0.0) return 1.0;
        uv = (uv - 0.5) * 2.0;
        // Adjust rounding radius based on warp
        float radius = 1.0 - (warp * 0.1);
        float d = length(max(abs(uv) - radius, 0.0));
        return 1.0 - smoothstep(0.0, max(0.01, softness * 0.2), d);
    }

    float vignette(vec2 uv, float amount, float softness) {
        if (amount <= 0.0) return 1.0;
        uv = (uv - 0.5) * 2.0;
        float v = length(uv);
        return smoothstep(1.5, 1.5 - amount * 0.8 - softness, v);
    }

    // GLSL mat3 constructors are column-major; use rows explicitly for the inverse.
    vec3 yiq2rgb(vec3 yiq) {
        return vec3(
            dot(yiq, vec3(1.0, 0.956, 0.621)),
            dot(yiq, vec3(1.0, -0.272, -0.647)),
            dot(yiq, vec3(1.0, -1.106, 1.703))
        );
    }

    vec3 rgb2yiq(vec3 c) {
        return vec3(
            (0.299*c.x + 0.587*c.y + 0.114*c.z),
            (0.596*c.x - 0.274*c.y - 0.322*c.z),
            (0.211*c.x - 0.523*c.y + 0.312*c.z)
        );
    }

    vec3 get(vec2 uv, float off, float d, float yscale) {
        float offd = off * d;
        return texture2D(tDiffuse, uv + vec2(offd, yscale * offd)).xyz;
    }

    float peak(float x, float xpos, float scale) {
        return clamp((1.0 - x) * scale * log(1.0 / abs(x - xpos)), 0.0, 1.0);
    }

    float random(vec2 st, float t) {
        return fract(sin(dot(st.xy + t, vec2(12.9898,78.233))) * 43758.5453123);
    }

    float crtValueNoise(vec2 pos, float seed) {
        vec2 cell = floor(pos);
        vec2 local = fract(pos);
        vec2 blend = local * local * (3.0 - 2.0 * local);
        float a = random(cell, seed);
        float b = random(cell + vec2(1.0, 0.0), seed);
        float c = random(cell + vec2(0.0, 1.0), seed);
        float d = random(cell + vec2(1.0, 1.0), seed);
        return mix(mix(a, b, blend.x), mix(c, d, blend.x), blend.y);
    }

    float crtLuma(vec3 color) {
        return dot(color, vec3(0.299, 0.587, 0.114));
    }

    float crtMotionLoopPhase() {
        float livePhase = step(0.5, motionEnabled) * time * clamp(motionSpeed, -2.0, 2.0) * 0.25;
        return fract(clamp(motionPhase, 0.0, 1.0) + livePhase);
    }

    float crtPhosphorBreathWave(float loopPhase) {
        float fundamental = sin(loopPhase * PI * 2.0 - PI * 0.5);
        float harmonic = sin(loopPhase * PI * 4.0 + PI * 0.22);
        return fundamental * 0.72 + harmonic * 0.28;
    }

    float crtLineTimebase(float line, float loopPhase) {
        float seed = floor(clamp(motionSeed, 0.0, 999.0) + 0.5);
        float slowBucket = floor(loopPhase * 36.0);
        float fastBucket = floor(loopPhase * 240.0);
        float slow = random(vec2(line * 0.037, slowBucket), 1.7 + seed * 0.17) - 0.5;
        float fast = random(vec2(line * 0.173, fastBucket), 4.1 + seed * 0.31) - 0.5;
        float drift = sin(loopPhase * PI * 6.0 + line * 0.017 + seed * 0.013) * 0.5;
        return slow * 0.55 + fast * 0.25 + drift * 0.2;
    }

    float crtMainsHum(vec2 uv, float loopPhase) {
        return sin(loopPhase * PI * 480.0 + uv.y * PI * 2.0) * 0.5 + 0.5;
    }

    float crtRollingBand(vec2 uv, float loopPhase) {
        float band = sin((uv.y * 2.75 - loopPhase) * PI * 2.0);
        float fine = sin((uv.y * 17.0 + loopPhase * 4.0) * PI * 2.0) * 0.18;
        return clamp(band * 0.5 + 0.5 + fine, 0.0, 1.0);
    }

    float crtGlassFocus(vec2 uv, float warp, float vignetteAmount) {
        vec2 p = (uv - 0.5) * 2.0;
        float r = dot(p, p);
        float edgeFocusLoss = smoothstep(0.45, 1.65, r) * clamp(warp * 0.42 + vignetteAmount * 0.18, 0.0, 0.55);
        return clamp(1.0 - edgeFocusLoss, 0.62, 1.0);
    }

    float crtMaskAging(vec2 pos) {
        float column = crtValueNoise(vec2(pos.x * 0.18, 11.0), 2.0);
        float row = crtValueNoise(vec2(17.0, pos.y * 0.18), 3.0);
        return mix(0.92, 1.08, column * 0.65 + row * 0.35);
    }

    float crtBeamEnergy(float luma, float scanWeight) {
        float highlight = smoothstep(0.18, 0.92, luma);
        float scanCore = smoothstep(0.48, 1.0, scanWeight);
        return clamp(0.46 + highlight * 0.62 + scanCore * 0.22, 0.0, 1.35);
    }

    float crtMaskSamplingFade(vec2 pos, float cellSize) {
        float footprint = max(fwidth(pos.x), fwidth(pos.y)) / max(cellSize, 0.5);
        return 1.0 - smoothstep(0.24, 0.92, footprint);
    }

    float crtScanSamplingFade(float scanPhase) {
        float phaseFootprint = fwidth(scanPhase);
        return 1.0 - smoothstep(PI * 1.05, PI * 2.35, phaseFootprint);
    }

    float crtDutyWindow(float phase, float duty, float feather) {
        float halfDuty = clamp(duty, 0.04, 1.0) * 0.5;
        float edge = max(feather, 0.001) * 0.5;
        float distanceToCenter = abs(fract(phase) - 0.5);
        return 1.0 - smoothstep(halfDuty, min(0.5, halfDuty + edge), distanceToCenter);
    }

    float crtBeamSweep(vec2 uv, float loopPhase) {
        float beamCycles = max(1.0, floor(max(scanRate, 0.01) * 4.0));
        float head = fract(loopPhase * beamCycles);
        float wrappedDistance = abs(fract(uv.y - head + 0.5) - 0.5) * resolution.y;
        float width = max(beamExposure, 0.1);
        return exp(-pow(wrappedDistance / width, max(beamFalloff, 0.25)));
    }

    float crtBeamEnvelope(vec2 uv) {
        vec2 centered = (uv - 0.5) * 2.0;
        float radiusSquared = dot(centered, centered);
        float spread = inversesqrt(1.0 + max(beamSpread, 0.0) * radiusSquared);
        return pow(clamp(spread, 0.0, 1.0), max(beamFalloff, 0.25));
    }

    float crtPowerMask(vec2 uv) {
        float progress = clamp(uCrtPowerTransition, 0.0, 1.0);
        float verticalHalf = mix(0.002, 0.56, smoothstep(0.0, 0.62, progress));
        float horizontalHalf = mix(0.08, 0.56, smoothstep(0.28, 1.0, progress));
        float vertical = 1.0 - smoothstep(verticalHalf * 0.82, verticalHalf, abs(uv.y - 0.5));
        float horizontal = 1.0 - smoothstep(horizontalHalf * 0.82, horizontalHalf, abs(uv.x - 0.5));
        return vertical * horizontal * step(0.001, progress);
    }

    vec3 crtPreserveTubeTone(vec3 source, vec3 processed) {
        float sourceLuma = max(crtLuma(source), 0.0);
        float processedLuma = max(crtLuma(processed), 0.001);
        float shadowProtection = 1.0 - smoothstep(0.04, 0.38, sourceLuma);
        float targetFloor = sourceLuma * mix(0.68, 0.82, shadowProtection);
        float lift = clamp(targetFloor / processedLuma, 1.0, 1.85);
        vec3 protectedTone = processed * lift;
        // Softer roll-off (was 0.42 from a 0.72 knee): hot phosphors keep
        // their punch; the tone lift no longer double-compresses with the
        // energy shoulder below.
        vec3 rolled = protectedTone / (vec3(1.0) + max(protectedTone - 0.8, 0.0) * 0.26);
        return mix(rolled, source, shadowProtection * 0.08);
    }

    vec3 crtSoftClipEnergy(vec3 color) {
        vec3 positive = max(color, vec3(0.0));
        float peak = max(max(positive.r, positive.g), positive.b);
        // Wider shoulder (was 0.88 with a 2.2 squeeze): highlights roll off
        // gently and bright areas still read as glowing instead of clipped.
        float shoulder = 0.9;
        float compressedPeak = shoulder + (1.0 - exp(-max(peak - shoulder, 0.0) * 1.6)) * 0.16;
        float energyScale = peak > shoulder ? compressedPeak / max(peak, 0.0001) : 1.0;
        return positive * energyScale;
    }

    vec3 crtHighlightHalation(vec2 uv, float energy, float focus) {
        vec2 nearStep = vec2(1.45 / resolution.x, 1.15 / resolution.y);
        vec2 wideStep = vec2(4.25 / resolution.x, 3.5 / resolution.y);
        vec3 center = texture2D(tDiffuse, uv).rgb;
        vec3 nearGlow = center * 0.34;
        nearGlow += texture2D(tDiffuse, uv + vec2(nearStep.x, 0.0)).rgb * 0.15;
        nearGlow += texture2D(tDiffuse, uv - vec2(nearStep.x, 0.0)).rgb * 0.15;
        nearGlow += texture2D(tDiffuse, uv + vec2(0.0, nearStep.y)).rgb * 0.13;
        nearGlow += texture2D(tDiffuse, uv - vec2(0.0, nearStep.y)).rgb * 0.13;

        vec3 wideGlow = texture2D(tDiffuse, uv + vec2(wideStep.x, wideStep.y)).rgb * 0.08;
        wideGlow += texture2D(tDiffuse, uv + vec2(-wideStep.x, wideStep.y)).rgb * 0.08;
        wideGlow += texture2D(tDiffuse, uv + vec2(wideStep.x, -wideStep.y)).rgb * 0.08;
        wideGlow += texture2D(tDiffuse, uv + vec2(-wideStep.x, -wideStep.y)).rgb * 0.08;

        // Tube bloom ring: an 8-tap golden-angle ring far outside the near
        // and wide taps, so bright regions bleed across the glass like real
        // phosphor halation instead of stopping at a 4 px halo. Tap radii
        // are static (index-only), so loop-close stays byte-exact.
        vec2 ringStep = vec2(11.5 / resolution.x, 9.5 / resolution.y);
        vec3 bloomGlow = vec3(0.0);
        for (int i = 0; i < 8; i++) {
            float ringAngle = float(i) * 2.39996323;
            float ringRadius = 0.72 + 0.56 * fract(float(i) * 0.37);
            vec2 ringOffset = vec2(cos(ringAngle), sin(ringAngle)) * ringStep * ringRadius;
            bloomGlow += texture2D(tDiffuse, uv + ringOffset).rgb;
        }
        bloomGlow *= 0.125;

        float highlight = smoothstep(0.28, 0.92, crtLuma(center));
        vec3 warm = vec3(1.14, 0.86, 0.62);
        vec3 edgeTint = mix(vec3(0.9, 0.98, 1.08), warm, focus);
        // Halation warms the core and cools the outer bloom — coated tube
        // glass separates the two halos spectrally.
        vec3 bloomTint = mix(warm, vec3(0.92, 0.98, 1.1), 0.55);
        vec3 glow = nearGlow * 0.64 + wideGlow * 0.2 * edgeTint + bloomGlow * 0.16 * bloomTint;
        return glow * mix(edgeTint, warm, highlight) * highlight * energy;
    }

    float crtSdfCircle(vec2 p, float radius) {
      return length(p) - radius;
    }

    float crtSdfRoundedBox(vec2 p, vec2 halfSize, float radius) {
      vec2 q = abs(p) - halfSize + radius;
      return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - radius;
    }

    float crtSdfHexagon(vec2 p, float radius) {
      vec2 q = abs(p);
      return max(q.y, q.x * 0.8660254 + q.y * 0.5) - radius;
    }

    float crtSdfDiamond(vec2 p, float radius) {
      return abs(p.x) + abs(p.y) - radius;
    }

    float crtSdfCoverage(float sdf, float extraFeather) {
      float focusLoss = 1.0 - clamp(beamFocus, 0.0, 1.0);
      float derivativeAa = fwidth(sdf) * mix(0.75, 1.8, focusLoss);
      float aa = clamp(derivativeAa, 0.0015, 0.085);
      aa += max(phosphorFeather + extraFeather, 0.001) * 0.14 + dotSoftness * 0.018;
      return 1.0 - smoothstep(-aa, aa, sdf);
    }

    float crtMaskSizeControl(float value) {
      return sqrt(clamp((value - 0.1) / 4.9, 0.0, 1.0));
    }

    float crtFillControl(float value, float gapWeight) {
      float normalizedFill = clamp((value - 0.04) / 0.96, 0.0, 1.0);
      float perceptualFill = mix(0.04, 1.0, sqrt(normalizedFill));
      return perceptualFill * (1.0 - clamp(maskGap, 0.0, 1.0) * gapWeight);
    }

    float crtPhosphorAspectControl() {
      return clamp((phosphorAspect - 0.5) / 2.0, 0.0, 1.0);
    }

    float crtDotEmitterRadius(float minRadius, float separatedRadius, float expand) {
      float baseRadius = mix(minRadius, separatedRadius, crtMaskSizeControl(dotRadius));
      float radius = baseRadius * crtFillControl(slotDutyX, 0.65);
      return min(radius + expand, separatedRadius);
    }

    float crtPeriodicPhosphorX(float cellX, float centerX) {
      return fract(cellX + triadPhase - centerX + 0.5) - 0.5;
    }

    float crtMaskRowShift(float row, float shiftAmount) {
      return mod(abs(row), 2.0) * clamp(shiftAmount, 0.0, 1.0) * 0.5;
    }

    vec2 crtEmitterLocalAtRow(vec2 cell, vec2 center, float row, float shiftAmount) {
      float localX = fract(
        cell.x + triadPhase + crtMaskRowShift(row, shiftAmount) - center.x + 0.5
      ) - 0.5;
      return vec2(localX, cell.y - (row + center.y));
    }

    float crtCircleEmitterSdf(
      vec2 cell,
      vec2 center,
      float shiftAmount,
      vec2 convergenceOffset,
      vec2 aspect,
      float radius
    ) {
      float row0 = floor(cell.y - center.y + convergenceOffset.y);
      vec2 local0 = (crtEmitterLocalAtRow(cell, center, row0, shiftAmount) + convergenceOffset) * aspect;
      vec2 local1 = (crtEmitterLocalAtRow(cell, center, row0 + 1.0, shiftAmount) + convergenceOffset) * aspect;
      return min(crtSdfCircle(local0, radius), crtSdfCircle(local1, radius));
    }

    float crtRoundedBoxEmitterSdf(
      vec2 cell,
      vec2 center,
      float shiftAmount,
      vec2 convergenceOffset,
      vec2 halfSize,
      float radius
    ) {
      float row0 = floor(cell.y - center.y + convergenceOffset.y);
      vec2 local0 = crtEmitterLocalAtRow(cell, center, row0, shiftAmount) + convergenceOffset;
      vec2 local1 = crtEmitterLocalAtRow(cell, center, row0 + 1.0, shiftAmount) + convergenceOffset;
      return min(
        crtSdfRoundedBox(local0, halfSize, radius),
        crtSdfRoundedBox(local1, halfSize, radius)
      );
    }

    float crtHexEmitterSdf(
      vec2 cell,
      vec2 center,
      float shiftAmount,
      vec2 convergenceOffset,
      vec2 aspect,
      float radius
    ) {
      float row0 = floor(cell.y - center.y + convergenceOffset.y);
      vec2 local0 = (crtEmitterLocalAtRow(cell, center, row0, shiftAmount) + convergenceOffset) * aspect;
      vec2 local1 = (crtEmitterLocalAtRow(cell, center, row0 + 1.0, shiftAmount) + convergenceOffset) * aspect;
      return min(crtSdfHexagon(local0, radius), crtSdfHexagon(local1, radius));
    }

    float crtDiamondEmitterSdf(
      vec2 cell,
      vec2 center,
      float shiftAmount,
      vec2 convergenceOffset,
      vec2 aspect,
      float radius
    ) {
      float row0 = floor(cell.y - center.y + convergenceOffset.y);
      vec2 local0 = (crtEmitterLocalAtRow(cell, center, row0, shiftAmount) + convergenceOffset) * aspect;
      vec2 local1 = (crtEmitterLocalAtRow(cell, center, row0 + 1.0, shiftAmount) + convergenceOffset) * aspect;
      return min(crtSdfDiamond(local0, radius), crtSdfDiamond(local1, radius));
    }

    vec3 crtApertureGrilleCoverage(vec2 cell, vec2 convergenceOffset, float expand) {
      float apertureWidth = mix(0.055, 0.15, crtMaskSizeControl(slotWidth));
      float halfWidth = min(
        apertureWidth * crtFillControl(slotDutyX, 0.65) + expand,
        0.15
      );
      vec3 coverage;
      coverage.r = crtSdfCoverage(
        abs(crtPeriodicPhosphorX(cell.x, -0.333) + convergenceOffset.x) - halfWidth,
        expand
      );
      coverage.g = crtSdfCoverage(
        abs(crtPeriodicPhosphorX(cell.x, 0.0) + convergenceOffset.x * 0.15) - halfWidth,
        expand
      );
      coverage.b = crtSdfCoverage(
        abs(crtPeriodicPhosphorX(cell.x, 0.333) - convergenceOffset.x) - halfWidth,
        expand
      );

      float wirePhase = abs(fract(cell.y * 0.5) - 0.5);
      float wireAa = max(fwidth(wirePhase), 0.0005);
      float wireWidth = wireAa * 0.75;
      float wire = 1.0 - smoothstep(wireWidth, wireWidth + wireAa * 1.5, wirePhase);
      return coverage * (1.0 - wire * clamp(supportWire, 0.0, 1.0));
    }

    vec3 crtShadowMaskCoverage(vec2 cell, vec2 convergenceOffset, float expand) {
      float radius = crtDotEmitterRadius(0.08, 0.135, expand);
      vec2 aspect = vec2(1.0, mix(1.16, 0.88, crtPhosphorAspectControl()));
      vec3 coverage;
      coverage.r = crtSdfCoverage(crtCircleEmitterSdf(cell, vec2(-0.29, 0.0), columnBrickShift, convergenceOffset, aspect, radius), expand);
      coverage.g = crtSdfCoverage(crtCircleEmitterSdf(cell, vec2(0.0, 0.0), columnBrickShift, convergenceOffset * 0.15, aspect, radius), expand);
      coverage.b = crtSdfCoverage(crtCircleEmitterSdf(cell, vec2(0.29, 0.0), columnBrickShift, -convergenceOffset, aspect, radius), expand);
      return coverage;
    }

    vec3 crtSlotMaskCoverage(vec2 cell, vec2 convergenceOffset, float expand) {
      float halfWidth = min(
        mix(0.055, 0.15, crtMaskSizeControl(slotWidth)) * crtFillControl(slotDutyX, 0.65) + expand,
        0.15
      );
      float aspectHeight = mix(0.16, 0.43, crtPhosphorAspectControl());
      float halfHeight = min(
        aspectHeight * crtFillControl(slotDutyY, 0.35) + expand,
        0.46
      );
      float radius = min(halfWidth, halfHeight) * clamp(phosphorRoundness, 0.0, 1.0);
      vec3 halfSize = vec3(halfWidth, halfHeight, radius);
      vec3 coverage;
      coverage.r = crtSdfCoverage(crtRoundedBoxEmitterSdf(cell, vec2(-0.333, 0.0), columnBrickShift, convergenceOffset, halfSize.xy, halfSize.z), expand);
      coverage.g = crtSdfCoverage(crtRoundedBoxEmitterSdf(cell, vec2(0.0, 0.0), columnBrickShift, convergenceOffset * 0.15, halfSize.xy, halfSize.z), expand);
      coverage.b = crtSdfCoverage(crtRoundedBoxEmitterSdf(cell, vec2(0.333, 0.0), columnBrickShift, -convergenceOffset, halfSize.xy, halfSize.z), expand);
      return coverage;
    }

    vec3 crtDeltaMaskCoverage(vec2 cell, vec2 convergenceOffset, float expand) {
      float radius = crtDotEmitterRadius(0.075, 0.18, expand);
      vec2 aspect = vec2(1.0, mix(1.1, 0.9, crtPhosphorAspectControl()));
      vec3 coverage;
      coverage.r = crtSdfCoverage(crtCircleEmitterSdf(cell, vec2(-0.24, -0.2), columnBrickShift, convergenceOffset, aspect, radius), expand);
      coverage.g = crtSdfCoverage(crtCircleEmitterSdf(cell, vec2(0.24, -0.2), columnBrickShift, convergenceOffset * 0.15, aspect, radius), expand);
      coverage.b = crtSdfCoverage(crtCircleEmitterSdf(cell, vec2(0.0, 0.23), columnBrickShift, -convergenceOffset, aspect, radius), expand);
      return coverage;
    }

    vec3 crtHexMaskCoverage(vec2 cell, vec2 convergenceOffset, float expand) {
      float radius = crtDotEmitterRadius(0.075, 0.115, expand);
      vec2 aspect = vec2(1.0, mix(1.12, 0.9, crtPhosphorAspectControl()));
      vec3 coverage;
      coverage.r = crtSdfCoverage(crtHexEmitterSdf(cell, vec2(-0.27, -0.18), columnBrickShift, convergenceOffset, aspect, radius), expand);
      coverage.g = crtSdfCoverage(crtHexEmitterSdf(cell, vec2(0.0, 0.18), columnBrickShift, convergenceOffset * 0.15, aspect, radius), expand);
      coverage.b = crtSdfCoverage(crtHexEmitterSdf(cell, vec2(0.27, -0.18), columnBrickShift, -convergenceOffset, aspect, radius), expand);
      return coverage;
    }

    vec3 crtDiamondMaskCoverage(vec2 cell, vec2 convergenceOffset, float expand) {
      float radius = crtDotEmitterRadius(0.08, 0.135, expand);
      vec2 aspect = vec2(1.0, mix(1.08, 0.92, crtPhosphorAspectControl()));
      vec3 coverage;
      coverage.r = crtSdfCoverage(crtDiamondEmitterSdf(cell, vec2(-0.29, 0.0), columnBrickShift, convergenceOffset, aspect, radius), expand);
      coverage.g = crtSdfCoverage(crtDiamondEmitterSdf(cell, vec2(0.0, 0.0), columnBrickShift, convergenceOffset * 0.15, aspect, radius), expand);
      coverage.b = crtSdfCoverage(crtDiamondEmitterSdf(cell, vec2(0.29, 0.0), columnBrickShift, -convergenceOffset, aspect, radius), expand);
      return coverage;
    }

    vec3 crtMonoDotCoverage(vec2 cell, vec2 convergenceOffset, float expand) {
      float radius = crtDotEmitterRadius(0.1, 0.34, expand);
      vec2 aspect = vec2(1.0, mix(1.16, 0.88, crtPhosphorAspectControl()));
      float dotCoverage = crtSdfCoverage(
        crtCircleEmitterSdf(cell, vec2(0.0), columnBrickShift, convergenceOffset * 0.15, aspect, radius),
        expand
      );
      return vec3(dotCoverage);
    }

    vec3 crtPhosphorCoverage(vec2 uv, vec2 cell, float expand) {
      vec2 radial = (uv - 0.5) * clamp(convergence, 0.0, 1.0) * 0.38;
      vec3 coverage = crtMonoDotCoverage(cell, radial, expand);
      if (maskType < 0.5) coverage = crtApertureGrilleCoverage(cell, radial, expand);
      else if (maskType < 1.5) coverage = crtShadowMaskCoverage(cell, radial, expand);
      else if (maskType < 2.5) coverage = crtSlotMaskCoverage(cell, radial, expand);
      else if (maskType < 3.5) coverage = crtDeltaMaskCoverage(cell, radial, expand);
      else if (maskType < 4.5) coverage = crtHexMaskCoverage(cell, radial, expand);
      else if (maskType < 5.5) coverage = crtDiamondMaskCoverage(cell, radial, expand);
      return coverage;
    }

    vec3 crtEmitterSignal(vec2 uv, vec3 processedSignal, vec3 sourceSignal, float projectedPitch) {
      vec2 texel = 1.0 / max(resolution, vec2(1.0));
      float channelOffset = projectedPitch * 0.26;
      vec3 sampledSignal = vec3(
        texture2D(tDiffuse, uv - vec2(channelOffset, 0.0) * texel).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv + vec2(channelOffset, 0.0) * texel).b
      );
      vec3 signalTransfer = processedSignal / max(sourceSignal, vec3(0.035));
      vec3 emitterSignal = clamp(sampledSignal * clamp(signalTransfer, vec3(0.0), vec3(3.5)), 0.0, 2.4);
      if (maskType > 5.5) {
        emitterSignal = vec3(crtLuma(emitterSignal));
      }
      return emitterSignal;
    }

    vec3 getPhosphorEmission(vec2 uv, vec2 surfacePos, vec3 processedSignal, vec3 sourceSignal) {
      float physicalPitch = max(maskPitch * macroZoom, 1.0);
      float viewScale = maskScaleLock > 0.5 ? 1.0 : max(uScale, 0.0001);
      float projectedPitch = physicalPitch * viewScale;
      vec2 cell = surfacePos / physicalPitch;

      vec3 core = crtPhosphorCoverage(uv, cell, 0.0);
      float haloExpansion = mix(0.085, 0.018, clamp(beamFocus, 0.0, 1.0));
      vec3 outer = crtPhosphorCoverage(uv, cell, haloExpansion);
      vec3 halo = max(outer - core, vec3(0.0));

      float grainNoise = crtValueNoise(cell * vec2(0.73, 0.61) + 17.0, 17.0) - 0.5;
      float grain = 1.0 + grainNoise * clamp(phosphorGrain, 0.0, 1.0) * 0.36;
      core *= grain * crtMaskAging(cell);

      vec3 emitterSignal = crtEmitterSignal(uv, processedSignal, sourceSignal, projectedPitch);
      float coreEnergy = max(crtLuma(core), 0.08);
      vec3 normalizedCore = clamp(core / coreEnergy, vec3(0.2), vec3(3.2));

      // Keep subpixel phosphor energy alive for the presentation resolve. The
      // old threshold erased the mask before it could be integrated, producing
      // a generic flat image at fit scale instead of an aggregate RGB texture.
      float distanceVisibility = smoothstep(0.28, 1.35, projectedPitch);
      float macroBlend = smoothstep(1.55, 4.6, projectedPitch);
      float zoomLod = maskScaleLock > 0.5
        ? 1.0
        : smoothstep(maskStartLOD, max(maskStartLOD + 0.001, maskEndLOD), uScale);
      distanceVisibility *= zoomLod;

      // Below about three pixels per triad the per-pixel phosphor coverage aliases into
      // rainbow moire; there the mask resolves to its area average instead.
      float triadResolve = smoothstep(1.6, 3.2, projectedPitch);
      vec3 filteredEmission = emitterSignal * mix(vec3(1.0), normalizedCore, 0.58 * triadResolve);
      float matrixStrength = clamp(blackMatrix, 0.0, 1.0);
      float blackLevel = clamp(maskNegativeSpaceBlackness, 0.0, 1.0);
      float matrixTransmission = mix(0.2, 0.012, matrixStrength) * mix(1.0, 0.35, blackLevel);
      float excitationGain = mix(1.25, 2.35, matrixStrength);
      vec3 macroEmission = emitterSignal * (vec3(matrixTransmission) + core * excitationGain);
      macroEmission += emitterSignal * halo * (0.28 + uCrtHalation * 0.72 + uCrtEmissionStrength * 0.16);

      float tint = clamp(phosphorTint, 0.0, 0.5);
      macroEmission = mix(macroEmission, vec3(crtLuma(macroEmission)), tint * 0.28);
      vec3 emission = mix(filteredEmission, macroEmission, macroBlend);

      float samplingRisk = smoothstep(0.55, 1.1, projectedPitch) * (1.0 - smoothstep(2.2, 4.2, projectedPitch));
      float feather = max(moireFeather, 0.001) * 0.2;
      float moireGate = smoothstep(
        clamp(moireThreshold - feather, 0.0, 1.0),
        clamp(moireThreshold + feather, 0.0, 1.0),
        samplingRisk
      );
      float moirePhase = (cell.x + cell.y * 0.37 + motionSeed * 0.013) * PI;
      vec3 chromaMoire = vec3(
        1.0 + sin(moirePhase) * moireChroma * 0.1,
        1.0 + sin(moirePhase + PI * 0.6667) * moireChroma * 0.1,
        1.0 + sin(moirePhase + PI * 1.3333) * moireChroma * 0.1
      );
      emission *= mix(vec3(1.0), chromaMoire, clamp(moireStrength * moireGate, 0.0, 1.0));

      return mix(processedSignal, emission, distanceVisibility);
    }

    void main() {
        vec4 originalColor = texture2D(tDiffuse, vUv);
        if (uCrtEffect < 0.5) {
            gl_FragColor = vec4(originalColor.rgb, 1.0);
            return;
        }

        vec2 uv = vUv;
        float loopPhase = crtMotionLoopPhase();
        float phosphorWave = crtPhosphorBreathWave(loopPhase);
        float phosphorPulse = 1.0 + phosphorWave * clamp(phosphorBreath, 0.0, 1.0) * 0.12;
        float temporalBucket = floor(loopPhase * 240.0);
        float seed = floor(clamp(motionSeed, 0.0, 999.0) + 0.5);

        float sourceLine = floor(uv.y * YRES + 0.5);

        // Line-correlated jitter and vertical hold drift.
        if (uCrtJitter > 0.0) {
            float lineDrift = crtLineTimebase(sourceLine, loopPhase);
            float verticalHold = sin(loopPhase * PI * 6.0) * 0.5 + random(vec2(0.0, floor(loopPhase * 24.0)), 9.0 + seed * 0.19) - 0.5;
            uv.x += lineDrift * uCrtJitter * 0.0035;
            uv.y += verticalHold * uCrtJitter * 0.0009;
        }

        float scany = floor(uv.y * YRES + 0.5);

        uv = curve(uv, uCrtWarp);

        // Calculate screen pixel position for scaling effects
        // We scale by uScale and offset by uOffset so the mask and scanlines
        // scale up when zooming in, making pixels more visible.
        vec2 pos = ((uv - 0.5) * resolution - uOffset) / uScale;

        // Screen bounds with rounded corners
        float edge = roundedCorners(uv, uCrtWarp, edgeSoftness);

        float vign = vignette(uv, uCrtVignette, edgeSoftness);
        float tubeFocus = crtGlassFocus(uv, uCrtWarp, uCrtVignette);
        float rollingBand = crtRollingBand(uv, loopPhase);
        float mainsHum = crtMainsHum(uv, loopPhase);
        float beamSweep = crtBeamSweep(uv, loopPhase);
        float beamEnvelope = crtBeamEnvelope(uv);

        float mframe = mod(temporalBucket, 2.0);
        uv.y += mframe * 1.0 / YRES * SCANFLICKER * uCrtFlicker;

        // interference
        float r = random(vec2(0.0, scany), temporalBucket + seed * 0.23);
        if (r > 0.995) {r *= 3.0;}
        float lineNoise = crtLineTimebase(scany, loopPhase) * 0.65 + random(vec2(scany * 0.37, floor(loopPhase * 120.0)), 5.0 + seed * 0.29) * 0.35 - 0.175;
        float ifx1 = INTERFERENCE1 * 2.0 / resolution.x * r * uCrtNoise * (0.6 + rollingBand * 0.8);
        float ifx2 = INTERFERENCE2 * (r * peak(uv.y, 0.2, 0.2)) * uCrtNoise;
        uv.x += ifx1 + -ifx2 + lineNoise * uCrtNoise * 0.0015;

        // luma fringing and chroma blur
        float d = 1.0 / XRES * (BLURSIZE + ifx2 * 100.0);

        vec3 sat = texture2D(tDiffuse, uv).xyz;
        float focusLoss = 1.0 - tubeFocus;
        if (focusLoss > 0.001) {
            vec2 focusStep = vec2(1.0 / resolution.x, 1.0 / resolution.y) * mix(0.0, 1.35, focusLoss);
            vec3 focusBlur = texture2D(tDiffuse, uv + vec2(focusStep.x, 0.0)).rgb;
            focusBlur += texture2D(tDiffuse, uv - vec2(focusStep.x, 0.0)).rgb;
            focusBlur += texture2D(tDiffuse, uv + vec2(0.0, focusStep.y)).rgb;
            focusBlur += texture2D(tDiffuse, uv - vec2(0.0, focusStep.y)).rgb;
            sat = mix(sat, focusBlur * 0.25, focusLoss * 0.38);
        }

        // Radial Chromatic aberration
        vec2 ca_shift = (uv - 0.5) * uCrtChromaticAberration * 0.01;
        if (uCrtChromaticAberration > 0.0) {
            sat.r = texture2D(tDiffuse, uv + ca_shift).r;
            sat.b = texture2D(tDiffuse, uv - ca_shift).b;
        }

        // Phosphor Motion Blur (Horizontal smear)
        if (phosphorMotionBlur > 0.0) {
            float blur_str = phosphorMotionBlur * 0.005;
            vec3 blur = vec3(0.0);

            vec3 sample1 = texture2D(tDiffuse, uv - vec2(blur_str, 0.0)).rgb;
            vec3 sample2 = texture2D(tDiffuse, uv - vec2(blur_str * 2.0, 0.0)).rgb;
            vec3 sample3 = texture2D(tDiffuse, uv - vec2(blur_str * 3.0, 0.0)).rgb;

            if (uCrtChromaticAberration > 0.0) {
                sample1.r = texture2D(tDiffuse, uv - vec2(blur_str, 0.0) + ca_shift).r;
                sample1.b = texture2D(tDiffuse, uv - vec2(blur_str, 0.0) - ca_shift).b;

                sample2.r = texture2D(tDiffuse, uv - vec2(blur_str * 2.0, 0.0) + ca_shift).r;
                sample2.b = texture2D(tDiffuse, uv - vec2(blur_str * 2.0, 0.0) - ca_shift).b;

                sample3.r = texture2D(tDiffuse, uv - vec2(blur_str * 3.0, 0.0) + ca_shift).r;
                sample3.b = texture2D(tDiffuse, uv - vec2(blur_str * 3.0, 0.0) - ca_shift).b;
            }

            blur += sample1 * 0.3;
            blur += sample2 * 0.2;
            blur += sample3 * 0.1;
            float smearEnergy = smoothstep(0.08, 0.92, crtLuma(sat));
            sat = mix(sat, sat + blur * (0.35 + smearEnergy * 0.65), phosphorMotionBlur);
        }

        // Convert RGB to YIQ for NTSC processing
        vec3 yiq = rgb2yiq(sat);

        // We'll approximate the blur on our YIQ channels directly
        vec3 sum_luma_rgb = vec3(0.0);
        vec3 sum_chroma_rgb = vec3(0.0);

        sum_luma_rgb += get(uv, -12.0, d, 0.67) * (-0.1);
        sum_chroma_rgb += get(uv, -12.0, d * CHROMASIZE, 0.67) * 0.0;

        sum_luma_rgb += get(uv, -9.0, d, 0.67) * (-0.2);
        sum_chroma_rgb += get(uv, -9.0, d * CHROMASIZE, 0.67) * 0.0;

        sum_luma_rgb += get(uv, -6.0, d, 0.67) * 0.1;
        sum_chroma_rgb += get(uv, -6.0, d * CHROMASIZE, 0.67) * 0.1;

        sum_luma_rgb += get(uv, -3.0, d, 0.67) * 0.4;
        sum_chroma_rgb += get(uv, -3.0, d * CHROMASIZE, 0.67) * 0.2;

        sum_luma_rgb += get(uv, 0.0, d, 0.67) * 0.6;
        sum_chroma_rgb += get(uv, 0.0, d * CHROMASIZE, 0.67) * 0.4;

        sum_luma_rgb += get(uv, 3.0, d, 0.67) * 0.4;
        sum_chroma_rgb += get(uv, 3.0, d * CHROMASIZE, 0.67) * 0.2;

        sum_luma_rgb += get(uv, 6.0, d, 0.67) * 0.1;
        sum_chroma_rgb += get(uv, 6.0, d * CHROMASIZE, 0.67) * 0.1;

        sum_luma_rgb += get(uv, 9.0, d, 0.67) * (-0.2);
        sum_chroma_rgb += get(uv, 9.0, d * CHROMASIZE, 0.67) * 0.0;

        sum_luma_rgb += get(uv, 12.0, d, 0.67) * (-0.1);
        sum_chroma_rgb += get(uv, 12.0, d * CHROMASIZE, 0.67) * 0.0;

        vec3 blurred_yiq = vec3(
            rgb2yiq(sum_luma_rgb).x,
            rgb2yiq(sum_chroma_rgb).y,
            rgb2yiq(sum_chroma_rgb).z
        );

        vec3 signal_yiq = mix(yiq, blurred_yiq, vec3(BLUR, CHROMABLUR, CHROMABLUR));
        signal_yiq.x *= 1.0 + (rollingBand - 0.5) * uCrtFlicker * 0.08 + (mainsHum - 0.5) * uCrtNoise * 0.04;
        signal_yiq.yz *= 1.0 + (rollingBand - 0.5) * uCrtNoise * 0.025;

        // Scanlines with blooming (brighter pixels have thicker scanlines)
        float luma = clamp(signal_yiq.x, 0.0, 1.0);
        // Scanlines follow a virtual tube of 960 x Spacing lines over the media height, so
        // they keep their look at any media size instead of aliasing away in a fitted view.
        float scan_y = maskScaleLock > 0.5
            ? (uv.y - 0.5) * resolution.y
            : pos.y / max(uMediaResolution.y, 1.0) * 960.0;
        float scanCycles = floor(abs(scanlineSpeed) * 10.0 + 0.5) * sign(scanlineSpeed);
        float scan_pos = scan_y * scanlineSpacing * PI * 2.0 + loopPhase * scanCycles * PI * 2.0;

        float scan_weight = cos(scan_pos) * 0.5 + 0.5;
        float scanSamplingFade = crtScanSamplingFade(scan_pos);
        scan_weight = mix(0.5, scan_weight, scanSamplingFade);
        float beamEnergy = crtBeamEnergy(luma, scan_weight);
        float effectiveBeamRadius = clamp(
            beamRadius + uCrtPhosphorPersistence * 0.45 + beamEnergy * 0.08 - (1.0 - tubeFocus) * 0.18,
            0.01,
            1.0
        );
        // Gaussian beam: each line is a spot profile whose width grows with its linear
        // luminance (a bright beam blooms into the gap), plus both neighbouring lines. The
        // profile is energy-normalized, so a thin dark-scene beam gets a brighter core instead
        // of dimming the picture; it multiplies light in linear space below.
        float lineCoord = scan_pos / (PI * 2.0);
        float lineDistance = abs(lineCoord - floor(lineCoord + 0.5));
        float beamSigma = mix(0.12, 0.3, sqrt(clamp(pow(luma, 2.2), 0.0, 1.0))) *
            mix(1.0, 1.3, 1.0 - tubeFocus) * (0.75 + 0.5 * effectiveBeamRadius);
        float beamProfile = exp(-0.5 * pow(lineDistance / beamSigma, 2.0)) +
            exp(-0.5 * pow((1.0 - lineDistance) / beamSigma, 2.0));
        float beamNorm = min(1.0 / (beamSigma * 2.5066283), 2.4);
        float beam = mix(1.0, beamProfile * beamNorm, scanSamplingFade);

        float scanBloom = beamEnergy * uCrtScanline * 0.06 * tubeFocus * phosphorPulse;
        float scanl = mix(1.0, beam + scanBloom, uCrtScanline);

        // Apply LOD to scanlines to prevent moire when zoomed out
        float scan_lod = maskScaleLock > 0.5 ? 1.0 : clamp((uScale - maskStartLOD) / max(0.001, maskEndLOD - maskStartLOD), 0.0, 1.0);
        scanl = mix(1.0, scanl, scan_lod);

        // Apply saturation and brightness
        signal_yiq.x *= uCrtBrightness;
        signal_yiq.yz *= uCrtSaturation;

        // Color subcarrier and crosstalk. As in NTSC, the subcarrier phase flips on every
        // tube line, so leaked chroma reads as a crawling checkerboard of dots rather than
        // vertical stripes; the flip fades with the scanlines once lines are unresolvable.
        float chroma_phase = loopPhase * PI * 160.0;
        float lineFlip = mix(1.0, 1.0 - 2.0 * mod(floor(lineCoord + 0.5), 2.0), scanSamplingFade);
        float mod_phase = chroma_phase + uv.x * CHROMA_MOD_FREQ * XRES * 2.0;

        float lchroma = length(signal_yiq.yz);
        float scarrier = uCrtDotCrawl * lchroma * lineFlip;
        float i_mod = cos(mod_phase);
        float q_mod = sin(mod_phase);

        signal_yiq.x *= CROSSTALK * scarrier * q_mod + 1.0 - ifx2 * 30.0;
        signal_yiq.y *= scarrier * i_mod + 1.0;
        signal_yiq.z *= scarrier * q_mod + 1.0;

        vec3 rgb = vign * edge * linearToSrgb(srgbToLinear(yiq2rgb(signal_yiq)) * scanl);
        float sweepExcitation = 1.0 + (beamSweep * 2.0 - 1.0) * clamp(beamRoll, 0.0, 1.0) * 0.12;
        rgb *= sweepExcitation * mix(1.0, beamEnvelope, 0.28);

        // Highlight-weighted halation through the glass rather than a flat glow.
        if (uCrtHalation > 0.0) {
            vec3 halation = crtHighlightHalation(uv, beamEnergy, tubeFocus);
            rgb += halation * uCrtHalation * uCrtBrightness * edge * vign * phosphorPulse;
        }

        // Contrast
        rgb = (rgb - 0.5) * uCrtContrast + 0.5;

        // Ensure black corners after contrast
        rgb *= edge;

        // Phosphor Mask
        if (uCrtMask > 0.0) {
            vec2 maskPos = maskScaleLock > 0.5 ? (uv - 0.5) * resolution : pos;
            vec3 phosphorEmission = getPhosphorEmission(uv, maskPos, rgb, sat);
            float excitation = uCrtMask * maskStrength;
            rgb = mix(rgb, phosphorEmission * (1.0 + beamEnergy * 0.08) * phosphorPulse, excitation);
        }

        rgb = crtPreserveTubeTone(sat, rgb);

        float emissionSeed = smoothstep(0.42, 0.98, crtLuma(rgb));
        rgb += rgb * emissionSeed * max(uCrtEmissionStrength, 0.0) * 0.32 * phosphorPulse;

        float powerMask = crtPowerMask(uv);
        float warmup = smoothstep(0.0, 1.0, uCrtPowerWarmup);
        float flashPhase = sin(clamp(uCrtPowerTransition, 0.0, 1.0) * PI);
        float powerFlash = step(0.5, uCrtPowerDirection) * flashPhase * uCrtPowerFlash;
        rgb = rgb * powerMask * warmup + vec3(powerFlash * powerMask * 0.22);

        rgb = crtSoftClipEnergy(rgb);

        float effectiveOpacity = mix(1.0, uCrtOpacity, clamp(uCrtPowerTransition, 0.0, 1.0));
        gl_FragColor = vec4(mix(originalColor.rgb, rgb, effectiveOpacity), 1.0);
    }
  `,
};
