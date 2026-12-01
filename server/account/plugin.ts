import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { Refusal } from '../guard';
import { accountEnabled, buildAccountApp, type FetchHandler } from './app';
import { sendResponse, toRequest } from './node-adapter';

type Next = (err?: unknown) => void;

/** O middleware de /api/* para o servidor Node do Vite, ou null quando o login está desligado. */
export function accountMiddleware(env: Record<string, string | undefined>) {
  if (!accountEnabled(env)) return null;
  let app: FetchHandler | null = null;
  return (req: IncomingMessage, res: ServerResponse, next: Next) => {
    const path = (req.url ?? '').split('?')[0] ?? '';
    if (path !== '/api' && !path.startsWith('/api/')) return next();
    app ??= buildAccountApp(env);
    const handle = app;
    void toRequest(req)
      .then(handle)
      .then((r) => sendResponse(res, r))
      .catch((err: unknown) => {
        const status = err instanceof Refusal ? err.status : 500;
        if (!res.headersSent)
          res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err instanceof Refusal ? err.reason : 'erro' }));
      });
  };
}

/**
 * Serve /api/* nos servidores de dev e preview do Vite com o mesmo handler da Vercel (FR-17).
 * Sem as variáveis de ambiente do login, não registra nada: /api/* cai no 404 do Vite (FR-13).
 */
export function accountPlugin(env: Record<string, string | undefined>): Plugin {
  const middleware = accountMiddleware(env);
  return {
    name: 'mllab-account',
    configureServer(server) {
      if (middleware) server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      if (middleware) server.middlewares.use(middleware);
    },
  };
}
