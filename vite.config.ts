import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function vercelApiDevPlugin(): Plugin {
  return {
    name: 'vercel-api-dev-middleware',
    configureServer(server) {
      dotenv.config({ path: path.resolve(__dirname, '.env.local'), override: false });
      dotenv.config({ path: path.resolve(__dirname, '.env'), override: false });

      server.middlewares.use('/api', async (req, res, next) => {
        const urlObj = new URL(req.url || '/', 'http://localhost');
        const cleanPath = urlObj.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
        if (!cleanPath || cleanPath.includes('..') || cleanPath.startsWith('_lib')) {
          return next();
        }

        const handlerFile = path.resolve(__dirname, 'api', `${cleanPath}.ts`);
        if (!fs.existsSync(handlerFile)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: `API route not found: /api/${cleanPath}` }));
          return;
        }

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const rawBody = Buffer.concat(chunks);
          const contentType = req.headers['content-type'] || '';
          let parsedBody: any = undefined;
          if (rawBody.length > 0 && contentType.includes('application/json')) {
            try {
              parsedBody = JSON.parse(rawBody.toString('utf8'));
            } catch {
              parsedBody = undefined;
            }
          }

          const query: Record<string, string> = {};
          urlObj.searchParams.forEach((value, key) => {
            query[key] = value;
          });

          const reqShim = Object.assign(req, {
            query,
            body: parsedBody,
            rawBody,
          });

          const resShim = Object.assign(res, {
            status(code: number) {
              res.statusCode = code;
              return resShim;
            },
            json(payload: unknown) {
              if (!res.headersSent) {
                res.setHeader('Content-Type', 'application/json');
              }
              res.end(JSON.stringify(payload));
              return resShim;
            },
            send(payload: unknown) {
              res.end(
                typeof payload === 'string' || Buffer.isBuffer(payload)
                  ? payload
                  : JSON.stringify(payload)
              );
              return resShim;
            },
          });

          const mod = await server.ssrLoadModule(`/api/${cleanPath}.ts`);
          if (typeof mod.default !== 'function') {
            resShim.status(500).json({ error: 'Invalid API handler export.' });
            return;
          }
          await mod.default(reqShim, resShim);
        } catch (err) {
          console.error('[Free Rose Dev API]', err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : 'Internal server error',
              })
            );
          }
        }
      });
    },
  };
}

export default defineConfig(() => {
  return {
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    plugins: [react(), tailwindcss(), vercelApiDevPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Allow dynamic preview / sandbox hosts like *.vercel.run
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
