/** O que a conta precisa do ambiente. Sem qualquer um destes, o login fica desligado (FR-13). */
export interface AccountEnv {
  databaseUrl: string;
  secret: string;
  /** Origem pública do site, ex.: https://mllab.vercel.app (cookies, callbacks e origens aceitas). */
  baseUrl: string;
  googleId: string;
  googleSecret: string;
}

const MIN_SECRET = 32;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/**
 * Lê o ambiente. Faltou algo → null (site sem login). Valor presente mas inseguro → lança,
 * para o servidor não subir mal configurado (A02, A04).
 */
export function readAccountEnv(env: Record<string, string | undefined>): AccountEnv | null {
  const databaseUrl = env.DATABASE_URL;
  const secret = env.BETTER_AUTH_SECRET;
  const base = env.BETTER_AUTH_URL;
  const googleId = env.GOOGLE_CLIENT_ID;
  const googleSecret = env.GOOGLE_CLIENT_SECRET;
  if (!databaseUrl || !secret || !base || !googleId || !googleSecret) return null;
  if (secret.length < MIN_SECRET)
    throw new Error(`BETTER_AUTH_SECRET precisa de ao menos ${String(MIN_SECRET)} caracteres`);
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new Error('BETTER_AUTH_URL inválida');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new Error('BETTER_AUTH_URL inválida');
  // http só no próprio computador: publicado, o cookie de sessão precisa de Secure (A02).
  if (url.protocol === 'http:' && !LOOPBACK_HOSTS.has(url.hostname))
    throw new Error('BETTER_AUTH_URL precisa de https fora do 127.0.0.1/localhost');
  return { databaseUrl, secret, baseUrl: url.origin, googleId, googleSecret };
}
