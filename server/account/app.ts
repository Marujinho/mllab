import type { Kysely } from 'kysely';
import { connectNeon } from '../db/connect';
import type { Database } from '../db/schema';
import { authOptions, createAuth } from './auth';
import { readAccountEnv } from './env';
import { createAccountHandler } from './routes';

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

/** O login está configurado neste ambiente? */
export const accountEnabled = (env: Record<string, string | undefined>) =>
  readAccountEnv(env) !== null;
