import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { sql, type Kysely } from 'kysely';
import type { Database } from '../db/schema.js';
import type { AccountEnv } from './env.js';

const DAY = 60 * 60 * 24;

/**
 * Login só com Google (FR-1, FR-2), sessão em cookie HttpOnly e SameSite=Lax, Secure em https
 * (A02, A07). A foto do Google não é guardada (LGPD art. 6, III).
 */
export function authOptions(
  db: Kysely<Database>,
  env: Omit<AccountEnv, 'databaseUrl'>,
): BetterAuthOptions {
  return {
    database: { db, type: 'postgres' },
    baseURL: env.baseUrl,
    basePath: '/api/auth',
    secret: env.secret,
    trustedOrigins: [env.baseUrl],
    socialProviders: {
      google: {
        clientId: env.googleId,
        clientSecret: env.googleSecret,
        // Sobrescreve a foto que o Google manda: ela não é guardada (minimização).
        mapProfileToUser: () => ({ image: undefined }),
      },
    },
    emailAndPassword: { enabled: false },
    session: { expiresIn: 30 * DAY, updateAge: DAY },
    rateLimit: { enabled: true },
    advanced: {
      useSecureCookies: env.baseUrl.startsWith('https:'),
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      // Explícito: o Better Auth desliga a checagem de origem quando detecta ambiente de teste.
      disableOriginCheck: false,
    },
    // Rotas do Better Auth que este site não usa: entregar o token do Google ao navegador, vincular
    // outras contas, editar nome/foto, apagar sem as nossas checagens (A01, A04, LGPD art. 6 III).
    disabledPaths: DISABLED_PATHS,
    databaseHooks: {
      // O login só precisa saber quem é a conta Google; tokens do Google não são guardados.
      account: {
        create: { before: (account) => Promise.resolve({ data: { ...account, ...NO_TOKENS } }) },
        update: { before: (account) => Promise.resolve({ data: { ...account, ...NO_TOKENS } }) },
      },
      session: {
        // A sessão não guarda IP nem navegador (o rate limit lê o IP do pedido, não do banco).
        create: {
          before: (session) =>
            Promise.resolve({ data: { ...session, ipAddress: null, userAgent: null } }),
          // Sessões vencidas desta pessoa saem a cada login novo (LGPD art. 15-16).
          after: async (session) => {
            await sql`delete from session where "userId" = ${session.userId} and "expiresAt" < now()`.execute(
              db,
            );
          },
        },
        update: {
          before: (session) =>
            Promise.resolve({ data: { ...session, ipAddress: null, userAgent: null } }),
        },
      },
    },
    telemetry: { enabled: false },
  };
}

const NO_TOKENS = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
};

export const DISABLED_PATHS = [
  '/get-access-token',
  '/refresh-token',
  '/link-social',
  '/unlink-account',
  '/account-info',
  '/list-accounts',
  '/update-user',
  '/delete-user',
  '/delete-user/callback',
  '/change-email',
];

/** Uma sessão serve para apagar a conta só se foi aberta há menos disto (login recente). */
export const FRESH_SESSION_MS = 24 * 60 * 60 * 1000;

export const createAuth = (options: BetterAuthOptions) => betterAuth(options);

/** O que as rotas da conta usam do Better Auth (a instância de teste também serve). */
export interface AccountAuth {
  handler: (request: Request) => Promise<Response>;
  api: {
    /** Com returnHeaders, vem também o Set-Cookie de quando a sessão é renovada. */
    getSession: (input: { headers: Headers; returnHeaders: true }) => Promise<{
      headers: Headers;
      response: { user: { id: string }; session: { createdAt: Date } } | null;
    }>;
  };
}
