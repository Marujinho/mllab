import type { PGlite } from '@electric-sql/pglite';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import type { Kysely } from 'kysely';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../db/schema';
import { testDb } from '../db/test-db';
import { authOptions, type AccountAuth } from './auth';
import { createAccountHandler } from './routes';

const BASE = 'http://127.0.0.1:5174';
const EVIL = 'https://evil.example';

let db: Kysely<Database>;
let pg: PGlite;
let auth: ReturnType<typeof makeAuth>;
let handle: (req: Request) => Promise<Response>;
let logs: string[];
let cookieA: string;
let cookieB: string;

function makeAuth(database: Kysely<Database>) {
  return betterAuth({
    ...authOptions(database, {
      secret: 's'.repeat(32),
      baseUrl: BASE,
      googleId: 'g',
      googleSecret: 's',
    }),
    plugins: [testUtils()],
  });
}

async function login(email: string): Promise<string> {
  const t = (await auth.$context).test;
  const user = await t.saveUser(t.createUser({ email, name: email }));
  const { headers } = await t.login({ userId: user.id });
  return headers.get('cookie') ?? '';
}

beforeEach(async () => {
  ({ db, pg } = await testDb());
  auth = makeAuth(db);
  logs = [];
  handle = createAccountHandler({ auth, db, baseUrl: BASE, log: (l) => logs.push(l) });
  cookieA = await login('ana@x.com');
  cookieB = await login('bia@x.com');
});

function call(
  method: string,
  path: string,
  opts: { cookie?: string; origin?: string | null; body?: unknown; type?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (opts.cookie) headers.cookie = opts.cookie;
  const origin = opts.origin === undefined ? BASE : opts.origin;
  if (origin) headers.origin = origin;
  if (opts.body !== undefined) headers['content-type'] = opts.type ?? 'application/json';
  return handle(
    new Request(`${BASE}${path}`, {
      method,
      headers,
      ...(opts.body !== undefined
        ? { body: typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body) }
        : {}),
    }),
  );
}

const progress = { pca: { seen: [0, 1], done: true } };

describe('GET /api/config', () => {
  it('diz que há login, sem cache', async () => {
    const r = await call('GET', '/api/config');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ login: true });
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
});

describe('/api/progress', () => {
  it('dono: grava por união e lê de volta (FR-3, FR-4, FR-5)', async () => {
    const r = await call('POST', '/api/progress', { cookie: cookieA, body: progress });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual(progress);
    const r2 = await call('POST', '/api/progress', {
      cookie: cookieA,
      body: { pca: { seen: [3], done: false } },
    });
    expect(await r2.json()).toEqual({ pca: { seen: [0, 1, 3], done: true } });
    const g = await call('GET', '/api/progress', { cookie: cookieA });
    expect(g.status).toBe(200);
    expect(g.headers.get('cache-control')).toBe('no-store');
    expect(await g.json()).toEqual({ pca: { seen: [0, 1, 3], done: true } });
  });

  it('sem sessão → 401 em todas as rotas (A01)', async () => {
    expect((await call('GET', '/api/progress')).status).toBe(401);
    expect((await call('POST', '/api/progress', { body: progress })).status).toBe(401);
    expect((await call('DELETE', '/api/progress')).status).toBe(401);
    expect((await call('DELETE', '/api/account', { body: { confirm: true } })).status).toBe(401);
    expect(
      (
        await call('GET', '/api/progress', {
          cookie: 'better-auth.session_token=forjado.assinatura',
        })
      ).status,
    ).toBe(401);
  });

  it('escrita de outra origem ou sem origem → 403, nada gravado (A01, CSRF)', async () => {
    expect(
      (await call('POST', '/api/progress', { cookie: cookieA, origin: EVIL, body: progress }))
        .status,
    ).toBe(403);
    expect(
      (await call('POST', '/api/progress', { cookie: cookieA, origin: null, body: progress }))
        .status,
    ).toBe(403);
    expect((await call('DELETE', '/api/progress', { cookie: cookieA, origin: EVIL })).status).toBe(
      403,
    );
    expect(
      (
        await call('DELETE', '/api/account', {
          cookie: cookieA,
          origin: EVIL,
          body: { confirm: true },
        })
      ).status,
    ).toBe(403);
    expect(await (await call('GET', '/api/progress', { cookie: cookieA })).json()).toEqual({});
  });

  it('A não lê nem zera o de B; o corpo não escolhe usuário (A01)', async () => {
    await call('POST', '/api/progress', { cookie: cookieB, body: progress });
    expect(await (await call('GET', '/api/progress', { cookie: cookieA })).json()).toEqual({});
    expect((await call('DELETE', '/api/progress', { cookie: cookieA })).status).toBe(204);
    expect(await (await call('GET', '/api/progress', { cookie: cookieB })).json()).toEqual(
      progress,
    );
    const forged = { pca: { seen: [0], done: true, userId: 'outro' } };
    expect((await call('POST', '/api/progress', { cookie: cookieA, body: forged })).status).toBe(
      400,
    );
  });

  it('corpo inválido → 400/413/415, nada gravado (FR-6, A05, A06, A08)', async () => {
    const bad = { "x'; drop table lesson_progress--": { seen: [], done: false } };
    expect((await call('POST', '/api/progress', { cookie: cookieA, body: bad })).status).toBe(400);
    expect(
      (
        await call('POST', '/api/progress', {
          cookie: cookieA,
          body: { pca: { seen: [9], done: false } },
        })
      ).status,
    ).toBe(400);
    expect((await call('POST', '/api/progress', { cookie: cookieA, body: '{oops' })).status).toBe(
      400,
    );
    expect(
      (await call('POST', '/api/progress', { cookie: cookieA, body: progress, type: 'text/plain' }))
        .status,
    ).toBe(415);
    const huge = `{"pca":{"seen":[],"done":false,"x":"${'a'.repeat(20_000)}"}}`;
    expect((await call('POST', '/api/progress', { cookie: cookieA, body: huge })).status).toBe(413);
    expect(await (await call('GET', '/api/progress', { cookie: cookieA })).json()).toEqual({});
  });

  it('zerar apaga o da conta (FR-8)', async () => {
    await call('POST', '/api/progress', { cookie: cookieA, body: progress });
    expect((await call('DELETE', '/api/progress', { cookie: cookieA })).status).toBe(204);
    expect(await (await call('GET', '/api/progress', { cookie: cookieA })).json()).toEqual({});
  });
});

describe('DELETE /api/account', () => {
  it('exige { confirm: true } (FR-10)', async () => {
    expect((await call('DELETE', '/api/account', { cookie: cookieA })).status).toBe(415);
    expect((await call('DELETE', '/api/account', { cookie: cookieA, body: {} })).status).toBe(400);
    expect(
      (
        await call('DELETE', '/api/account', {
          cookie: cookieA,
          body: { confirm: true, userId: 'b' },
        })
      ).status,
    ).toBe(400);
  });

  it('apaga tudo da pessoa e só dela; a sessão morre junto (FR-10, LGPD art. 18 VI)', async () => {
    await call('POST', '/api/progress', { cookie: cookieA, body: progress });
    await call('POST', '/api/progress', { cookie: cookieB, body: progress });
    const me = (await auth.api.getSession({ headers: new Headers({ cookie: cookieA }) }))?.user.id;
    expect(
      (await call('DELETE', '/api/account', { cookie: cookieA, body: { confirm: true } })).status,
    ).toBe(204);
    for (const [table, col] of [
      ['"user"', 'id'],
      ['session', '"userId"'],
      ['account', '"userId"'],
      ['lesson_progress', 'user_id'],
    ] as const) {
      const n = (
        await pg.query<{ n: number }>(`select count(*)::int as n from ${table} where ${col} = $1`, [
          me,
        ])
      ).rows[0]?.n;
      expect(n, table).toBe(0);
    }
    expect((await call('GET', '/api/progress', { cookie: cookieA })).status).toBe(401);
    expect(await (await call('GET', '/api/progress', { cookie: cookieB })).json()).toEqual(
      progress,
    );
  });
});

describe('sessão', () => {
  it('depois de sair, o mesmo cookie não vale mais (FR-9, A07)', async () => {
    const out = await call('POST', '/api/auth/sign-out', { cookie: cookieA, body: {} });
    expect(out.status).toBe(200);
    expect((await call('GET', '/api/progress', { cookie: cookieA })).status).toBe(401);
  });

  it('get-session devolve o usuário da sessão pela rota do Better Auth', async () => {
    const r = await call('GET', '/api/auth/get-session', { cookie: cookieA });
    expect(((await r.json()) as { user: { email: string } }).user.email).toBe('ana@x.com');
  });
});

describe('erros', () => {
  it('rota desconhecida → 404, método errado → 405', async () => {
    expect((await call('GET', '/api/nada', { cookie: cookieA })).status).toBe(404);
    expect((await call('PUT', '/api/progress', { cookie: cookieA, body: progress })).status).toBe(
      405,
    );
    expect((await call('POST', '/api/config', { body: {} })).status).toBe(405);
  });

  it('banco fora → 503 genérico e log sem dados pessoais (A09, A10)', async () => {
    await pg.close();
    const r = await call('POST', '/api/progress', { cookie: cookieA, body: progress });
    expect(r.status).toBe(503);
    const body = (await r.json()) as { error: string; id: string };
    expect(body.error).toBe('indisponível');
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    const line = logs.at(-1) ?? '';
    expect(line).toContain(body.id);
    expect(line).not.toMatch(/ana@x\.com|session_token|pca/);
  });

  it('recusas são logadas sem cookie, corpo ou e-mail (A09)', async () => {
    await call('POST', '/api/progress', { cookie: cookieA, origin: EVIL, body: progress });
    const line = logs.at(-1) ?? '';
    expect(line).toContain('recusado POST /api/progress');
    expect(line).toContain('origem não permitida');
    expect(line).not.toMatch(/session_token|ana@x\.com|"seen"/);
  });
});

it('a instância de teste satisfaz a interface usada pelas rotas', () => {
  const typed: AccountAuth = auth;
  expect(typed).toBeDefined();
});

describe('minimização e endurecimento (revisão)', () => {
  const userIdOf = async (cookie: string) =>
    (await auth.api.getSession({ headers: new Headers({ cookie }) }))?.user.id ?? '';

  it('sessão não guarda IP nem navegador (LGPD art. 6, III)', async () => {
    const rows = await pg.query<{ ip: string | null; ua: string | null }>(
      `select "ipAddress" as ip, "userAgent" as ua from session`,
    );
    expect(rows.rows.length).toBeGreaterThan(0);
    for (const r of rows.rows) expect(r).toEqual({ ip: null, ua: null });
  });

  it('a conta Google não guarda tokens (A04, LGPD art. 6, III)', async () => {
    const ctx = await auth.$context;
    const userId = await userIdOf(cookieA);
    await ctx.internalAdapter.createAccount({
      userId,
      providerId: 'google',
      accountId: 'g-1',
      accessToken: 'at',
      refreshToken: 'rt',
      idToken: 'it',
    });
    const row = (
      await pg.query<Record<string, unknown>>(
        `select "accessToken", "refreshToken", "idToken" from account where "userId" = $1`,
        [userId],
      )
    ).rows[0];
    expect(row).toEqual({ accessToken: null, refreshToken: null, idToken: null });
  });

  it('login novo apaga as sessões vencidas da mesma pessoa', async () => {
    const userId = await userIdOf(cookieA);
    await pg.query(
      `insert into session (id, "userId", token, "expiresAt", "createdAt", "updatedAt") values ('velha', $1, 'tv', now() - interval '1 day', now() - interval '31 day', now() - interval '31 day')`,
      [userId],
    );
    const t = (await auth.$context).test;
    await t.login({ userId });
    const left = await pg.query(`select id from session where id = 'velha'`);
    expect(left.rows).toHaveLength(0);
  });

  it('rotas do Better Auth que o site não usa estão desligadas', async () => {
    expect((await call('GET', '/api/auth/get-access-token', { cookie: cookieA })).status).toBe(404);
    expect(
      (await call('POST', '/api/auth/update-user', { cookie: cookieA, body: { name: 'x' } }))
        .status,
    ).toBe(404);
    expect(
      (
        await call('POST', '/api/auth/link-social', {
          cookie: cookieA,
          body: { provider: 'google' },
        })
      ).status,
    ).toBe(404);
    expect(
      (await call('POST', '/api/auth/delete-user', { cookie: cookieA, body: {} })).status,
    ).toBe(404);
  });

  it('apagar a conta exige login recente (sessão de mais de 24 h → 403)', async () => {
    await pg.query(`update session set "createdAt" = now() - interval '2 day'`);
    const r = await call('DELETE', '/api/account', { cookie: cookieA, body: { confirm: true } });
    expect(r.status).toBe(403);
    expect(await count('"user"', 'id', await userIdOf(cookieA))).toBe(1);
  });

  it('métodos que são chaves do protótipo → 405, não 500', async () => {
    for (const m of ['toString', 'constructor', 'hasOwnProperty'])
      expect((await call(m, '/api/progress', { cookie: cookieA })).status, m).toBe(405);
  });

  it('sessão renovada no pedido: o cookie novo volta na resposta', async () => {
    await pg.query(
      `update session set "updatedAt" = now() - interval '2 day', "expiresAt" = now() + interval '1 hour'`,
    );
    const r = await call('GET', '/api/progress', { cookie: cookieA });
    expect(r.status).toBe(200);
    expect(r.headers.getSetCookie().some((c) => c.includes('session_token'))).toBe(true);
  });
});

async function count(table: string, col: string, id: string) {
  return (
    await pg.query<{ n: number }>(`select count(*)::int as n from ${table} where ${col} = $1`, [id])
  ).rows[0]?.n;
}
