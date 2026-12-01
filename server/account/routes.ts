import type { Kysely } from 'kysely';
import { ACCOUNT_LIMITS } from '../../src/account/protocol.js';
import type { Database } from '../db/schema.js';
import { clean, NO_STORE, Refusal } from '../guard.js';
import { APIError } from 'better-auth/api';
import { FRESH_SESSION_MS, type AccountAuth } from './auth.js';
import { clearProgress, deleteUser, getProgress, mergeProgress } from './progress-repo.js';
import { parseDeleteAccount, parseProgress } from './request.js';

export interface AccountOptions {
  auth: AccountAuth;
  db: Kysely<Database>;
  /** Origem pública do site: a única aceita em escritas (A01, CSRF). */
  baseUrl: string;
  log?: (line: string) => void;
}

type Method = 'GET' | 'POST' | 'DELETE';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE },
  });
const empty = () => new Response(null, { status: 204, headers: NO_STORE });

/** Lê um corpo JSON com limite, sem confiar no Content-Length (A06). */
async function readJson(req: Request, limit: number): Promise<unknown> {
  const type = (req.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') throw new Refusal(415, 'content-type deve ser application/json');
  const tooBig = `corpo passa de ${String(Math.round(limit / 1024))} KB`;
  if (Number(req.headers.get('content-length') ?? '0') > limit) throw new Refusal(413, tooBig);
  const reader = req.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const r = await reader?.read();
    if (!r || r.done) break;
    size += r.value.byteLength;
    if (size > limit) {
      await reader?.cancel();
      throw new Refusal(413, tooBig);
    }
    chunks.push(r.value);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Refusal(400, 'JSON inválido');
  }
}

/**
 * A API da conta: /api/config, /api/auth/* (Better Auth), /api/progress e /api/account.
 * Cada rota de dados checa, nesta ordem, método, origem (escritas), sessão e corpo, e só então
 * age, sempre com o id do usuário da sessão (PRD login §12, matriz de autorização).
 */
export function createAccountHandler(options: AccountOptions) {
  const log = options.log ?? console.warn;
  const origin = new URL(options.baseUrl).origin;

  type Session = { userId: string; createdAt: Date };
  const routes: Record<
    string,
    Partial<Record<Method, (req: Request, s: Session) => Promise<Response>>>
  > = {
    '/api/progress': {
      GET: async (_req, { userId }) => json(200, await getProgress(options.db, userId)),
      POST: async (req, { userId }) =>
        json(
          200,
          await mergeProgress(
            options.db,
            userId,
            parseProgress(await readJson(req, ACCOUNT_LIMITS.body)),
          ),
        ),
      DELETE: async (_req, { userId }) => {
        await clearProgress(options.db, userId);
        return empty();
      },
    },
    '/api/account': {
      DELETE: async (req, { userId, createdAt }) => {
        parseDeleteAccount(await readJson(req, ACCOUNT_LIMITS.body));
        // Apagar é irreversível: só com login recente (um cookie esquecido não basta).
        if (Date.now() - createdAt.getTime() > FRESH_SESSION_MS)
          throw new Refusal(403, 'sessão antiga: entre de novo para apagar a conta');
        await deleteUser(options.db, userId);
        return empty();
      },
    },
  };

  async function data(req: Request, path: string): Promise<Response> {
    const route = routes[path];
    if (!route) throw new Refusal(404, 'rota não encontrada');
    const handler = Object.hasOwn(route, req.method) ? route[req.method as Method] : undefined;
    if (!handler) throw new Refusal(405, `método ${clean(req.method)} não permitido`);
    if (req.method !== 'GET' && req.headers.get('origin') !== origin)
      throw new Refusal(403, 'origem não permitida');
    let found: Awaited<ReturnType<AccountAuth['api']['getSession']>>;
    try {
      found = await options.auth.api.getSession({ headers: req.headers, returnHeaders: true });
    } catch (err) {
      if (err instanceof APIError && err.status === 'UNAUTHORIZED')
        throw new Refusal(401, 'sem sessão');
      throw err;
    }
    if (!found.response) throw new Refusal(401, 'sem sessão');
    const res = await handler(req, {
      userId: found.response.user.id,
      createdAt: new Date(found.response.session.createdAt),
    });
    // Sessão renovada neste pedido: o cookie novo vai junto (senão expira mesmo com uso).
    for (const c of found.headers.getSetCookie()) res.headers.append('set-cookie', c);
    return res;
  }

  return async function handle(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    try {
      if (path === '/api/config') {
        if (req.method !== 'GET')
          throw new Refusal(405, `método ${clean(req.method)} não permitido`);
        return json(200, { login: true });
      }
      if (path === '/api/auth' || path.startsWith('/api/auth/'))
        return await options.auth.handler(req);
      return await data(req, path);
    } catch (err) {
      if (err instanceof Refusal) {
        // Uma linha por recusa: método, caminho, origem e motivo; nunca corpo, cookie ou e-mail (A09).
        log(
          `[mllab] recusado ${clean(req.method)} ${clean(path)} origem=${clean(req.headers.get('origin') ?? undefined)} motivo=${err.reason}`,
        );
        return json(err.status, { error: err.reason });
      }
      // Erro inesperado (banco fora, etc.): resposta genérica e um id para achar no log (A10).
      const id = crypto.randomUUID();
      const name = err instanceof Error ? err.name : 'erro';
      log(`[mllab] erro ${clean(req.method)} ${clean(path)} id=${id} tipo=${clean(name)}`);
      return json(503, { error: 'indisponível', id });
    }
  };
}
