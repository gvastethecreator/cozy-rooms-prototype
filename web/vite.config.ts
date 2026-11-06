import { defineConfig, type Plugin } from 'vite';
import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import { basename, extname, join, normalize, resolve, sep } from 'node:path';

// Los personajes y logos viven en ../assets (los escribe otro hilo). En dev se sirven en /assets;
// al compilar se copian a dist/assets (el Worker los sirve como estáticos). El código compilado va a dist/build.
// Solo se publica lo que usa la app (catálogo, manifest y hoja de cada personaje, logos): las fuentes, el registro
// HD, capturas, referencias y herramientas quedan fuera. El banco prueba3d.html usa la fuente solo en desarrollo.
const ASSETS = resolve(import.meta.dirname, '../assets');
const SOLO_FUENTE = /^(capturas|herramientas|fuente\..*|registro-hd\.json|referencia.*|README.md)$/i;
const TIPOS: Record<string, string> = { '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

const assets = (): Plugin => {
  let salida = '';
  return {
    name: 'assets-compartidos',
    configResolved(config) { salida = resolve(config.root, config.build.outDir); }, // respeta --outDir
    configureServer(server) {
      server.middlewares.use('/assets', (req, res, next) => {
        let ruta: string;
        try { ruta = normalize(join(ASSETS, decodeURIComponent((req.url ?? '').split('?')[0]))); } catch { return next(); }
        if (!ruta.startsWith(ASSETS + sep) || !existsSync(ruta) || !statSync(ruta).isFile()) return next();
        res.setHeader('Content-Type', TIPOS[extname(ruta)] ?? 'application/octet-stream');
        createReadStream(ruta).pipe(res);
      });
    },
    closeBundle() {
      if (existsSync(ASSETS)) cpSync(ASSETS, join(salida, 'assets'), { recursive: true, filter: ruta => !SOLO_FUENTE.test(basename(ruta)) });
    },
  };
};

export default defineConfig({
  base: '/',
  plugins: [assets()],
  build: {
    assetsDir: 'build', chunkSizeWarningLimit: 900,
    // three.js va en su propio chunk: si no, el empaquetador lo mete en el primero que lo usa (salía como «animacion»)
    // y al medir no se ve qué baja cada pantalla.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }] } } },
  },
});
