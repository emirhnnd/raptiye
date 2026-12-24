import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import type {} from 'vitest/config';

/** Geliştirirken Vercel işlevinin aynısını yerelde çalıştırır. */
function localApi(key: string | undefined): Plugin {
  return {
    name: 'yerel-api',
    configureServer(server) {
      server.middlewares.use('/api/niyet', async (req, res) => {
        const { handleIntent, handleStatus } = await import('./src/core/server.ts');
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const out =
          req.method === 'POST'
            ? await handleIntent(new Request('http://localhost/api/niyet', { method: 'POST', body: Buffer.concat(chunks) }), key)
            : handleStatus(key);
        res.writeHead(out.status, Object.fromEntries(out.headers));
        res.end(await out.text());
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), localApi(loadEnv(mode, process.cwd(), '').GEMINI_API_KEY)],
  test: { include: ['tests/**/*.test.ts'] },
}));
