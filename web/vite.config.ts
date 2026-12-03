import { defineConfig, type Plugin } from 'vite';
import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import { basename, extname, join, normalize, resolve, sep } from 'node:path';

// Characters and logos live in ../assets. In dev they are served at /assets;
// the build copies them to dist/assets (the Worker serves them as static files). Compiled code goes to dist/build.
// Only what the app uses is published (catalog, manifest and sheet of each character, logos): sources, the HD
// registry, captures, references and tools stay out. The test3d.html bench uses the source in development only.
const ASSETS = resolve(import.meta.dirname, '../assets');
const SOURCE_ONLY = /^(captures|tools|source\..*|hd-registry\.json|reference.*|README.md)$/i;
const TYPES: Record<string, string> = { '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

const assets = (): Plugin => {
  let output = '';
  return {
    name: 'shared-assets',
    configResolved(config) { output = resolve(config.root, config.build.outDir); }, // honors --outDir
    configureServer(server) {
      server.middlewares.use('/assets', (req, res, next) => {
        let route: string;
        try { route = normalize(join(ASSETS, decodeURIComponent((req.url ?? '').split('?')[0]))); } catch { return next(); }
        if (!route.startsWith(ASSETS + sep) || !existsSync(route) || !statSync(route).isFile()) return next();
        res.setHeader('Content-Type', TYPES[extname(route)] ?? 'application/octet-stream');
        createReadStream(route).pipe(res);
      });
    },
    closeBundle() {
      if (existsSync(ASSETS)) cpSync(ASSETS, join(output, 'assets'), { recursive: true, filter: route => !SOURCE_ONLY.test(basename(route)) });
    },
  };
};

export default defineConfig({
  base: '/',
  plugins: [assets()],
  server: { port: 22333, strictPort: true },
  preview: { port: 22334, strictPort: true },
  // The voice worker (tts-worker.ts) loads only the runtime it uses (WebGPU or WebAssembly), in chunks of its own.
  worker: { format: 'es' },
  build: {
    assetsDir: 'build', chunkSizeWarningLimit: 900,
    // three.js goes in its own chunk: otherwise the bundler puts it in the first chunk that uses it (it came out as «animation»)
    // and measurements do not show what each screen downloads.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }] } } },
  },
});
