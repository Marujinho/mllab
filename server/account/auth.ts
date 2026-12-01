import { betterAuth, type BetterAuthOptions } from 'better-auth';
import type { Kysely } from 'kysely';
import type { Database } from '../db/schema';
import type { AccountEnv } from './env';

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
    telemetry: { enabled: false },
  };
}

export const createAuth = (options: BetterAuthOptions) => betterAuth(options);

/** O que as rotas da conta usam do Better Auth (a instância de teste também serve). */
export interface AccountAuth {
  handler: (request: Request) => Promise<Response>;
  api: {
    getSession: (input: { headers: Headers }) => Promise<{ user: { id: string } } | null>;
  };
}
