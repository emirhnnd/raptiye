import { defineConfig } from 'vite';

/** Vercel işlevini tek dosyaya paketler: src/server/niyet.ts -> api/niyet.js */
export default defineConfig({
  publicDir: false,
  ssr: { noExternal: true },
  build: { ssr: 'src/server/niyet.ts', outDir: 'api', emptyOutDir: true, minify: false, target: 'node22' },
});
