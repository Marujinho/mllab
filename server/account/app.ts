import type { Kysely } from 'kysely';
import { connectNeon } from '../db/connect.js';
import type { Database } from '../db/schema.js';
import { authOptions, createAuth } from './auth.js';
import { readAccountEnv } from './env.js';
import { createAccountHandler } from './routes.js';

export type FetchHandler = (req: Request) => Promise<Response>;

const notFound: FetchHandler = () =>
  Promise.resolve(
    new Response(JSON.stringify({ error: 'login desligado' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    }),
  );

/**
 * Monta a API da conta a partir do ambiente. Sem as variáveis, toda rota responde 404 e o site
 * segue sem login (FR-13). O único lugar que escolhe o banco de produção.
 */
export function buildAccountApp(
  env: Record<string, string | undefined>,
  connect: (url: string) => Kysely<Database> = connectNeon,
): FetchHandler {
  const e = readAccountEnv(env);
  if (!e) return notFound;
  const db = connect(e.databaseUrl);
  const auth = createAuth(authOptions(db, e));
  return createAccountHandler({ auth, db, baseUrl: e.baseUrl });
}

/**
 * Na Vercel, vercel.json reescreve /api/<resto> para /api?route=<resto> (o padrão documentado de
 * catch-all). Aqui o pedido volta a ter o caminho original, sem o parâmetro, antes do roteamento.
 * Se a plataforma já entregar o caminho original, só tira o parâmetro.
 */
export function restoreApiPath(req: Request): Request {
  const url = new URL(req.url);
  const route = url.searchParams.get('route');
  if (route === null) return req;
  url.searchParams.delete('route');
  if (url.pathname === '/api' || url.pathname === '/api/')
    url.pathname = `/api/${route.replace(/^\/+/, '')}`;
  return new Request(url, req);
}

/** O login está configurado neste ambiente? */
export const accountEnabled = (env: Record<string, string | undefined>) =>
  readAccountEnv(env) !== null;
