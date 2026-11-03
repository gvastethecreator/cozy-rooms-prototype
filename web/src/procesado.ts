import * as THREE from 'three';

// Palette literals from Shader Boss: src/constants/paletteCategories/classic-collection.ts.
const PALETAS: Record<number, readonly string[]> = {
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

const aLineal = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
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

type Colores = { srgb: THREE.Vector3[]; lineal: THREE.Vector3[]; lab: THREE.Vector3[]; cantidad: number };
const colores = new Map<number, Colores>();
function coloresDe(id: number): Colores {
  const existente = colores.get(id);
  if (existente) return existente;
  const hex = PALETAS[id] ?? [];
  const srgb = Array.from({ length: 32 }, (_, i) => {
    const n = parseInt(hex[i] ?? '000000', 16);
    return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  });
  const lineal = srgb.map(c => new THREE.Vector3(aLineal(c.x), aLineal(c.y), aLineal(c.z)));
  const datos = { srgb, lineal, lab: lineal.map(oklab), cantidad: hex.length };
  colores.set(id, datos);
  return datos;
}

export function uniformesPaleta(): Record<string, THREE.IUniform> {
  const c = coloresDe(2);
  return {
    uPaletaActiva: { value: 1 }, uPaletaCantidad: { value: c.cantidad },
    uPaletaSRGB: { value: c.srgb }, uPaletaLineal: { value: c.lineal }, uPaletaLab: { value: c.lab },
    uPaletaDither: { value: 0.6 }, uPaletaPatron: { value: 0 },
  };
}

export function aplicarPaleta(material: THREE.ShaderMaterial, paleta: number, dither: number, patron: number, activo: boolean) {
  const c = coloresDe(paleta);
  const u = material.uniforms;
  u.uPaletaActiva.value = activo && c.cantidad > 0 ? 1 : 0;
  if (u.uPaletaSRGB.value !== c.srgb) {
    u.uPaletaCantidad.value = c.cantidad;
    u.uPaletaSRGB.value = c.srgb;
    u.uPaletaLineal.value = c.lineal;
    u.uPaletaLab.value = c.lab;
  }
  u.uPaletaDither.value = Math.max(0, Math.min(1, dither));
  u.uPaletaPatron.value = patron === 1 ? 1 : 0;
}

export const PALETA_GLSL = /* glsl */ `
  uniform int uPaletaActiva;
  uniform int uPaletaCantidad;
  uniform vec3 uPaletaSRGB[32];
  uniform vec3 uPaletaLineal[32];
  uniform vec3 uPaletaLab[32];
  uniform float uPaletaDither;
  uniform int uPaletaPatron;

  vec3 paletaLineal(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
  }
  vec3 paletaLab(vec3 c) {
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
  float distanciaPaleta(vec3 a, vec3 b) {
    vec3 d = a - b;
    return dot(d * d, vec3(2.8, 1.0, 1.0));
  }
  float paletaBayer2(vec2 p) {
    vec2 q = mod(floor(p), 2.0);
    return q.y < .5 ? q.x * 2.0 : 3.0 - q.x * 2.0;
  }
  float paletaUmbral(vec2 p) {
    p = floor(p);
    float b4 = paletaBayer2(p) * 4.0 + paletaBayer2(floor(p * .5));
    if (uPaletaPatron == 0) return (b4 + .5) / 16.0;
    return (b4 * 4.0 + paletaBayer2(floor(p * .25)) + .5) / 64.0;
  }

  // Input and returned palette entries are display sRGB; mixing density models linear light.
  vec3 reducirPaleta(vec3 displaySRGB, vec2 lowPixel) {
    if (uPaletaActiva == 0 || uPaletaCantidad == 0) return displaySRGB;
    vec3 lineal = paletaLineal(displaySRGB);
    vec3 lab = paletaLab(lineal);
    int ancla = 0;
    float mejor = 1e10;
    for (int i = 0; i < 32; i++) {
      if (i >= uPaletaCantidad) break;
      float error = distanciaPaleta(lab, uPaletaLab[i]);
      if (error < mejor) { mejor = error; ancla = i; }
    }
    if (uPaletaDither <= 0.0 || mejor < 1e-10) return uPaletaSRGB[ancla];

    int pareja = ancla;
    float densidad = 0.0;
    vec3 base = uPaletaLineal[ancla];
    for (int i = 0; i < 32; i++) {
      if (i >= uPaletaCantidad) break;
      if (i == ancla) continue;
      vec3 delta = uPaletaLineal[i] - base;
      float t = clamp(dot(lineal - base, delta) / max(dot(delta, delta), 1e-10), 0.0, 1.0);
      float separacion = distanciaPaleta(uPaletaLab[ancla], uPaletaLab[i]);
      // A small separation cost favors local ramps over distant complementary stipple.
      float error = distanciaPaleta(lab, paletaLab(base + delta * t)) + .04 * t * (1.0 - t) * separacion;
      if (error < mejor) { mejor = error; pareja = i; densidad = t; }
    }
    // Strength fades from nearest-only to the full linear-light mixing density.
    return densidad * uPaletaDither > paletaUmbral(lowPixel) ? uPaletaSRGB[pareja] : uPaletaSRGB[ancla];
  }
`;
