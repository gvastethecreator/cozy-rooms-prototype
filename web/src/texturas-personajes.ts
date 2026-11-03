import * as THREE from 'three';

export type RegistroPose = { origen: [number, number, number, number]; destino: [number, number, number, number] };
type Registro = { tamano: [number, number]; vistas: RegistroPose[][] };
export type TexturaPersonaje = { textura: THREE.CanvasTexture; registro: Registro };

let registros: Promise<Record<string, Registro>> | undefined;

/** Decode the original art only for seated figures. Its 64px space is geometric, not a bitmap size. */
export async function cargarTexturaPersonaje(id: string): Promise<TexturaPersonaje> {
  registros ??= fetch('/assets/personajes/registro-hd.json').then(r => {
    if (!r.ok) throw new Error('Could not load character registration.');
    return r.json();
  });
  const [catalogo, imagen] = await Promise.all([registros, new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load original character art: ${id}`));
    img.src = `/assets/personajes/${id}/fuente.webp`;
  })]);
  const registro = catalogo[id];
  if (!registro || imagen.naturalWidth !== registro.tamano[0] || imagen.naturalHeight !== registro.tamano[1]) throw new Error(`Invalid character registration: ${id}`);

  // Remove the source's key color before texture filtering. No palette reduction or resizing.
  const canvas = document.createElement('canvas');
  canvas.width = imagen.naturalWidth; canvas.height = imagen.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(imagen, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height), d = pixels.data;
  const fondo = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < fondo.length; i++) {
    const p = i * 4;
    fondo[i] = Math.min(d[p], d[p + 2]) - d[p + 1] > 90 && d[p] > 120 && d[p + 2] > 120 ? 1 : 0;
  }
  for (let i = 0; i < fondo.length; i++) {
    const p = i * 4;
    if (fondo[i]) { d[p] = d[p + 1] = d[p + 2] = d[p + 3] = 0; continue; }
    const x = i % canvas.width, y = Math.floor(i / canvas.width);
    const borde = (x > 0 && fondo[i - 1]) || (x < canvas.width - 1 && fondo[i + 1]) || (y > 0 && fondo[i - canvas.width]) || (y < canvas.height - 1 && fondo[i + canvas.width]);
    if (borde) {
      // Estimate coverage against the color just inside the contour, preserving purple artwork.
      const dx = (x > 0 ? fondo[i - 1] : 0) - (x < canvas.width - 1 ? fondo[i + 1] : 0);
      const dy = (y > 0 ? fondo[i - canvas.width] : 0) - (y < canvas.height - 1 ? fondo[i + canvas.width] : 0);
      const nx = Math.max(0, Math.min(canvas.width - 1, x + dx * 2));
      const ny = Math.max(0, Math.min(canvas.height - 1, y + dy * 2));
      const q = (ny * canvas.width + nx) * 4;
      if (!fondo[q / 4] && q !== p) {
        const fr = d[q] - 255, fg = d[q + 1], fb = d[q + 2] - 255;
        const denom = fr * fr + fg * fg + fb * fb;
        const alpha = Math.max(0.01, Math.min(1, ((d[p] - 255) * fr + d[p + 1] * fg + (d[p + 2] - 255) * fb) / Math.max(1, denom)));
        d[p] = Math.max(0, (d[p] - (1 - alpha) * 255) / alpha);
        d[p + 1] /= alpha;
        d[p + 2] = Math.max(0, (d[p + 2] - (1 - alpha) * 255) / alpha);
        d[p + 3] = Math.round(255 * alpha);
      }
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const textura = new THREE.CanvasTexture(canvas);
  // Filter premultiplied sRGB texels; the character shader unpremultiplies before decoding color.
  textura.colorSpace = THREE.NoColorSpace;
  textura.premultiplyAlpha = true;
  textura.magFilter = THREE.LinearFilter;
  textura.minFilter = THREE.LinearMipmapLinearFilter;
  return { textura, registro };
}
