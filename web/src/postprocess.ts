import * as THREE from 'three';

// Palette literals from Shader Boss: src/constants/paletteCategories/classic-collection.ts.
const PALETTES: Record<number, readonly string[]> = {
  1: [
    '1a1c2c', '5d275d', 'b13e53', 'ef7d57', 'ffcd75', 'a7f070', '38b764', '257179',
    '29366f', '3b5dc9', '41a6f6', '73eff7', 'f4f4f4', '94b0c2', '566c86', '333c57',
  ],
  2: [
    '000000', '222034', '45283c', '663931', '8f563b', 'df7126', 'd9a066', 'eec39a',
    'fbf236', '99e550', '6abe30', '37946e', '4b692f', '524b24', '323c39', '3f3f74',
    '306082', '5b6ee1', '639bff', '5fcde4', 'cbdbfc', 'ffffff', '9badb7', '847e87',
    '696a6a', '595652', '76428a', 'ac3232', 'd95763', 'd77bba', '8f974a', '8a6f30',
  ],
};

const toLinear = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
function oklab(c: THREE.Vector3) {
  const l = Math.cbrt(0.4122214708 * c.x + 0.5363325363 * c.y + 0.0514459929 * c.z);
  const m = Math.cbrt(0.2119034982 * c.x + 0.6806995451 * c.y + 0.1073969566 * c.z);
  const s = Math.cbrt(0.0883024619 * c.x + 0.2817188376 * c.y + 0.6299787005 * c.z);
  return new THREE.Vector3(
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  );
}

type Colors = { srgb: THREE.Vector3[]; linear: THREE.Vector3[]; lab: THREE.Vector3[]; count: number };
const colors = new Map<number, Colors>();
function colorsOf(id: number): Colors {
  const existing = colors.get(id);
  if (existing) return existing;
  const hex = PALETTES[id] ?? [];
  const srgb = Array.from({ length: 32 }, (_, i) => {
    const n = parseInt(hex[i] ?? '000000', 16);
    return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  });
  const linear = srgb.map(c => new THREE.Vector3(toLinear(c.x), toLinear(c.y), toLinear(c.z)));
  const data = { srgb, linear, lab: linear.map(oklab), count: hex.length };
  colors.set(id, data);
  return data;
}

export function paletteUniforms(): Record<string, THREE.IUniform> {
  const c = colorsOf(2);
  return {
    uActivePalette: { value: 1 }, uPaletteSize: { value: c.count },
    uPaletteSRGB: { value: c.srgb }, uLinearPalette: { value: c.linear }, uPaletteLab: { value: c.lab },
    uPaletteDither: { value: 0.6 }, uPalettePattern: { value: 0 },
  };
}

export function applyPalette(material: THREE.ShaderMaterial, palette: number, dither: number, pattern: number, active: boolean) {
  const c = colorsOf(palette);
  const u = material.uniforms;
  u.uActivePalette.value = active && c.count > 0 ? 1 : 0;
  if (u.uPaletteSRGB.value !== c.srgb) {
    u.uPaletteSize.value = c.count;
    u.uPaletteSRGB.value = c.srgb;
    u.uLinearPalette.value = c.linear;
    u.uPaletteLab.value = c.lab;
  }
  u.uPaletteDither.value = Math.max(0, Math.min(1, dither));
  u.uPalettePattern.value = pattern === 1 ? 1 : 0;
}

export const PALETTE_GLSL = /* glsl */ `
  uniform int uActivePalette;
  uniform int uPaletteSize;
  uniform vec3 uPaletteSRGB[32];
  uniform vec3 uLinearPalette[32];
  uniform vec3 uPaletteLab[32];
  uniform float uPaletteDither;
  uniform int uPalettePattern;

  vec3 linearPalette(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
  }
  vec3 paletteLab(vec3 c) {
    vec3 lms = pow(max(vec3(
      dot(c, vec3(.4122214708, .5363325363, .0514459929)),
      dot(c, vec3(.2119034982, .6806995451, .1073969566)),
      dot(c, vec3(.0883024619, .2817188376, .6299787005))
    ), vec3(0.0)), vec3(1.0 / 3.0));
    return vec3(
      dot(lms, vec3(.2104542553, .7936177850, -.0040720468)),
      dot(lms, vec3(1.9779984951, -2.4285922050, .4505937099)),
      dot(lms, vec3(.0259040371, .7827717662, -.8086757660))
    );
  }
  float paletteDistance(vec3 a, vec3 b) {
    vec3 d = a - b;
    return dot(d * d, vec3(2.8, 1.0, 1.0));
  }
  float paletteBayer2(vec2 p) {
    vec2 q = mod(floor(p), 2.0);
    return q.y < .5 ? q.x * 2.0 : 3.0 - q.x * 2.0;
  }
  float thresholdPalette(vec2 p) {
    p = floor(p);
    float b4 = paletteBayer2(p) * 4.0 + paletteBayer2(floor(p * .5));
    if (uPalettePattern == 0) return (b4 + .5) / 16.0;
    return (b4 * 4.0 + paletteBayer2(floor(p * .25)) + .5) / 64.0;
  }

  // Input and returned palette entries are display sRGB; mixing density models linear light.
  vec3 reducePalette(vec3 displaySRGB, vec2 lowPixel) {
    if (uActivePalette == 0 || uPaletteSize == 0) return displaySRGB;
    vec3 linear = linearPalette(displaySRGB);
    vec3 lab = paletteLab(linear);
    int anchor = 0;
    float best = 1e10;
    for (int i = 0; i < 32; i++) {
      if (i >= uPaletteSize) break;
      float error = paletteDistance(lab, uPaletteLab[i]);
      if (error < best) { best = error; anchor = i; }
    }
    if (uPaletteDither <= 0.0 || best < 1e-10) return uPaletteSRGB[anchor];

    int couple = anchor;
    float density = 0.0;
    vec3 base = uLinearPalette[anchor];
    for (int i = 0; i < 32; i++) {
      if (i >= uPaletteSize) break;
      if (i == anchor) continue;
      vec3 delta = uLinearPalette[i] - base;
      float t = clamp(dot(linear - base, delta) / max(dot(delta, delta), 1e-10), 0.0, 1.0);
      float separation = paletteDistance(uPaletteLab[anchor], uPaletteLab[i]);
      // A small separation cost favors local ramps over distant complementary stipple.
      float error = paletteDistance(lab, paletteLab(base + delta * t)) + .04 * t * (1.0 - t) * separation;
      if (error < best) { best = error; couple = i; density = t; }
    }
    // Strength fades from nearest-only to the full linear-light mixing density.
    return density * uPaletteDither > thresholdPalette(lowPixel) ? uPaletteSRGB[couple] : uPaletteSRGB[anchor];
  }
`;
