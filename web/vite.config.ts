import { defineConfig, type Plugin } from 'vite';
import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

// Los personajes y logos viven en ../assets (los escribe otro hilo). En dev se sirven en /assets;
// al compilar se copian a dist/assets. El código compilado va a dist/build para no chocar.
const ASSETS = resolve(import.meta.dirname, '../assets');
const TIPOS: Record<string, string> = { '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

const assets = (): Plugin => ({
  name: 'assets-compartidos',
  configureServer(server) {
    server.middlewares.use('/assets', (req, res, next) => {
      const ruta = normalize(join(ASSETS, decodeURIComponent((req.url ?? '').split('?')[0])));
      if (!ruta.startsWith(ASSETS) || !existsSync(ruta) || !statSync(ruta).isFile()) return next();
      res.setHeader('Content-Type', TIPOS[extname(ruta)] ?? 'application/octet-stream');
      createReadStream(ruta).pipe(res);
    });
  },
  closeBundle() {
    if (existsSync(ASSETS)) cpSync(ASSETS, resolve(import.meta.dirname, 'dist/assets'), { recursive: true });
  },
});

export default defineConfig({
  base: './',
  plugins: [assets()],
  build: { assetsDir: 'build', chunkSizeWarningLimit: 900 },
});
