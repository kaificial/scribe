import type { ServerResponse } from 'node:http';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// cross-origin isolation lets onnx runtime run the local model on every cpu core
// (shared-memory wasm threads); credentialless keeps cross-origin fonts and model downloads working.
// production sends the same pair from vercel.json
const ISOLATION_HEADERS = {
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'credentialless',
};

interface DevVercelResponse extends ServerResponse {
    status(code: number): DevVercelResponse;
    json(data: unknown): void;
}

// gives node's response the express-style status().json() that the vercel handler calls
function asVercelResponse(res: ServerResponse): DevVercelResponse {
    const vres = res as DevVercelResponse;
    vres.status = (code) => {
        res.statusCode = code;
        return vres;
    };
    vres.json = (data) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(data));
    };
    return vres;
}

// serves the /api/convert vercel function under `vite dev`, so cloud mode works with
// `npm run dev` alone. in production vercel routes /api/* itself
function vercelApiDevPlugin(): Plugin {
    return {
        name: 'vercel-api-dev',
        apply: 'serve',
        config(_, { mode }) {
            // vite only exposes VITE_-prefixed vars; the handler reads process.env directly, as on vercel
            for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), ''))) {
                process.env[key] ??= value;
            }
        },
        configureServer(server) {
            server.middlewares.use('/api/convert', async (req, res, next) => {
                if (req.method !== 'POST' && req.method !== 'OPTIONS') return next();

                const chunks: Buffer[] = [];
                for await (const chunk of req) chunks.push(chunk as Buffer);
                let body: unknown = {};
                try {
                    body = JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}');
                } catch {
                    // the handler validates the payload and answers with a proper error
                }
                Object.assign(req, { body });

                try {
                    const { default: handler } = await server.ssrLoadModule('/api/convert.ts');
                    await handler(req, asVercelResponse(res));
                } catch (err) {
                    console.error('[dev] /api/convert crashed:', err);
                    asVercelResponse(res).status(500).json({ error: 'Internal error in dev API handler.' });
                }
            });
        },
    };
}

export default defineConfig({
    server: {
        port: 3000,
        host: '0.0.0.0',
        headers: ISOLATION_HEADERS,
    },
    preview: {
        headers: ISOLATION_HEADERS,
    },
    plugins: [react(), vercelApiDevPlugin()],
    test: {
        environment: 'jsdom',
        include: ['src/**/*.test.{ts,tsx}', 'api/**/*.test.ts'],
    },
});
