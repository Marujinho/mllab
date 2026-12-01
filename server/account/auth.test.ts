import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { describe, expect, it } from 'vitest';
import { testDb } from '../db/test-db';
import { authOptions, type AccountAuth } from './auth';
import { readAccountEnv } from './env';

const ENV = {
  DATABASE_URL: 'postgres://u:p@h/db?sslmode=require',
  BETTER_AUTH_SECRET: 's'.repeat(32),
  BETTER_AUTH_URL: 'https://mllab.example/',
  GOOGLE_CLIENT_ID: 'gid',
  GOOGLE_CLIENT_SECRET: 'gsecret',
};
const BASE = 'http://127.0.0.1:5174';
const KEYS = { secret: ENV.BETTER_AUTH_SECRET, googleId: 'g', googleSecret: 's' };

describe('readAccountEnv', () => {
  it('lê o ambiente completo e normaliza a URL para a origem', () => {
    expect(readAccountEnv(ENV)).toEqual({
      databaseUrl: ENV.DATABASE_URL,
      secret: ENV.BETTER_AUTH_SECRET,
      baseUrl: 'https://mllab.example',
      googleId: 'gid',
      googleSecret: 'gsecret',
    });
  });

  it('qualquer variável ausente desliga o login (FR-13)', () => {
    for (const k of Object.keys(ENV))
      expect(readAccountEnv({ ...ENV, [k]: undefined }), k).toBeNull();
    expect(readAccountEnv({ ...ENV, GOOGLE_CLIENT_ID: '' })).toBeNull();
    expect(readAccountEnv({})).toBeNull();
  });

  it('http só no próprio computador; publicado exige https (A02)', () => {
    expect(readAccountEnv({ ...ENV, BETTER_AUTH_URL: 'http://127.0.0.1:5174' })?.baseUrl).toBe(
      'http://127.0.0.1:5174',
    );
    expect(readAccountEnv({ ...ENV, BETTER_AUTH_URL: 'http://localhost:4174' })?.baseUrl).toBe(
      'http://localhost:4174',
    );
    expect(() => readAccountEnv({ ...ENV, BETTER_AUTH_URL: 'http://mllab.vercel.app' })).toThrow(
      /https/,
    );
  });

  it('recusa secret curto e URL inválida (A04, A02)', () => {
    expect(() => readAccountEnv({ ...ENV, BETTER_AUTH_SECRET: 's'.repeat(31) })).toThrow(/32/);
    expect(() => readAccountEnv({ ...ENV, BETTER_AUTH_URL: 'mllab' })).toThrow(/inválida/);
    expect(() => readAccountEnv({ ...ENV, BETTER_AUTH_URL: 'ftp://mllab.example' })).toThrow(
      /inválida/,
    );
  });
});

describe('authOptions', () => {
  it('só Google, origem única, cookies seguros em https, rate limit ligado', async () => {
    const { db } = await testDb();
    const o = authOptions(db, { ...KEYS, baseUrl: 'https://mllab.example' });
    expect(Object.keys(o.socialProviders ?? {})).toEqual(['google']);
    expect(o.emailAndPassword?.enabled).toBe(false);
    expect(o.trustedOrigins).toEqual(['https://mllab.example']);
    expect(o.advanced?.useSecureCookies).toBe(true);
    expect(o.advanced?.defaultCookieAttributes).toEqual({ httpOnly: true, sameSite: 'lax' });
    expect(o.rateLimit?.enabled).toBe(true);
    expect(o.advanced?.disableOriginCheck).toBe(false);
    expect(authOptions(db, { ...KEYS, baseUrl: BASE }).advanced?.useSecureCookies).toBe(false);
  });

  it('o usuário vindo do Google não leva a foto (LGPD art. 6, III)', async () => {
    const { db } = await testDb();
    const auth = betterAuth(authOptions(db, { ...KEYS, baseUrl: BASE }));
    const google = (await auth.$context).socialProviders.find((p) => p.id === 'google');
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const idToken = `${part({ alg: 'none' })}.${part({ sub: '1', name: 'Ana', email: 'ana@x.com', email_verified: true, picture: 'https://foto' })}.x`;
    const info = await google?.getUserInfo({ idToken });
    expect(info?.user).toMatchObject({ name: 'Ana', email: 'ana@x.com' });
    expect(info?.user.image).toBeUndefined();
  });

  it('sobe contra o Postgres; o fluxo do Google usa state e PKCE e só volta para o site (A07)', async () => {
    const { db } = await testDb();
    const auth = betterAuth({
      ...authOptions(db, { ...KEYS, baseUrl: BASE }),
      plugins: [testUtils()],
    });
    const typed: AccountAuth = auth;
    expect(
      (await typed.api.getSession({ headers: new Headers(), returnHeaders: true })).response,
    ).toBeNull();

    const signIn = (origin: string, callbackURL: string, cookie?: string) =>
      auth.handler(
        new Request(`${BASE}/api/auth/sign-in/social`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}) },
          body: JSON.stringify({ provider: 'google', callbackURL }),
        }),
      );
    const ok = await signIn(BASE, `${BASE}/`);
    expect(ok.status).toBe(200);
    const { url } = (await ok.json()) as { url: string };
    const google = new URL(url);
    expect(google.hostname).toBe('accounts.google.com');
    expect(google.searchParams.get('state')).toBeTruthy();
    expect(google.searchParams.get('code_challenge_method')).toBe('S256');
    expect(google.searchParams.get('scope')).toContain('email');
    // Volta só para o próprio site; com cookie, a origem também é conferida (CSRF).
    expect((await signIn(BASE, 'https://evil.example/')).status).toBe(403);
    expect((await signIn('https://evil.example', `${BASE}/`, 'a=1')).status).toBe(403);
  });
});
