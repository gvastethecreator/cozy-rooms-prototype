// Junta dist/ en un solo HTML autocontenido (JS, CSS, personajes y logos incrustados) para revisarlo sin servidor.
// Uso: npm run revision  → ../design/sala-iso.html
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '..');
const dist = join(raiz, 'dist');
const assets = resolve(raiz, '../assets');
let html = readFileSync(join(dist, 'index.html'), 'utf8');

const incrustar = (ruta) => readFileSync(join(dist, ruta.replace(/^\.\//, '')), 'utf8').replaceAll('</script', '<\/script').replaceAll('</style', '<\/style');
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, h) => `<style>${incrustar(h)}</style>`);
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, '');
html = html.replace(/<link rel="modulepreload"[^>]*>/g, '');

const dato = (ruta, tipo) => `data:${tipo};base64,${readFileSync(ruta).toString('base64')}`;
const incrustados = { catalogo: [], manifests: {}, hojas: {}, logos: {} };
const cat = join(assets, 'personajes/catalogo.json');
if (existsSync(cat)) {
  incrustados.catalogo = JSON.parse(readFileSync(cat, 'utf8'));
  for (const id of incrustados.catalogo) {
    const m = JSON.parse(readFileSync(join(assets, 'personajes', id, 'manifest.json'), 'utf8'));
    incrustados.manifests[id] = m;
    incrustados.hojas[id] = dato(join(assets, 'personajes', id, m.hoja), 'image/png');
  }
}
const logos = join(assets, 'proveedores');
if (existsSync(logos)) for (const f of readdirSync(logos).filter(f => f.endsWith('.svg'))) incrustados.logos[f.slice(0, -4)] = dato(join(logos, f), 'image/svg+xml');

const js = incrustar(readdirSync(join(dist, 'build')).filter(f => f.endsWith('.js')).map(f => `build/${f}`)[0]);
html = html.replace('</body>', () => `<script>window.__ASSETS__=${JSON.stringify(incrustados)}</script>\n<script type="module">${js}</script>\n</body>`);
const salida = resolve(raiz, '../design/sala-iso.html');
writeFileSync(salida, html);
console.log(`${salida} · ${(html.length / 1024).toFixed(0)} KB · ${incrustados.catalogo.length} personajes · ${Object.keys(incrustados.logos).length} logos`);
