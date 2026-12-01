import { useSyncExternalStore } from 'react';
import { currentProgress, onProgressChange, replaceProgress, resetProgress } from '../progress';
import {
  deleteAccountRequest,
  fetchAccountConfig,
  resetAccountProgress,
  startSync,
  type Sync,
} from './sync';

/** off: o site não tem login (build estático, sem env) · loading · out: deslogado · in: logado. */
export type AccountState =
  | { kind: 'off' }
  | { kind: 'loading' }
  | { kind: 'out'; message?: string }
  | { kind: 'in'; name: string };

let state: AccountState = { kind: 'loading' };
const subs = new Set<() => void>();
let sync: Sync | null = null;

function set(next: AccountState) {
  state = next;
  subs.forEach((f) => f());
}

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

/** O client do Better Auth só carrega quando o site tem login (não pesa no build estático). */
const authClient = (() => {
  let p: Promise<ReturnType<typeof import('better-auth/react').createAuthClient>> | null = null;
  return () =>
    (p ??= import('better-auth/react').then((m) => m.createAuthClient({ basePath: '/api/auth' })));
})();

function logout(message?: string) {
  sync?.stop();
  sync = null;
  // Computador compartilhado: a próxima pessoa não vê o progresso desta (FR-9).
  resetProgress();
  set({ kind: 'out', ...(message ? { message } : {}) });
}

function startAccountSync() {
  sync?.stop();
  sync = startSync({
    fetch: (input, init) => fetch(input, init),
    getLocal: currentProgress,
    replace: replaceProgress,
    onChange: onProgressChange,
    onUnauthorized: () => logout('Sua sessão terminou. Entre de novo para salvar na conta.'),
  });
}

/** Na carga da página: descobre se há login e se há sessão; logado, junta e sincroniza. */
export async function initAccount(): Promise<void> {
  if (!(await fetchAccountConfig())) return set({ kind: 'off' });
  const error = new URLSearchParams(window.location.search).get('error');
  try {
    const client = await authClient();
    const { data } = await client.getSession();
    if (!data)
      return set({
        kind: 'out',
        ...(error ? { message: 'Não deu para entrar com o Google. Tente de novo.' } : {}),
      });
    set({ kind: 'in', name: data.user.name });
    startAccountSync();
  } catch {
    set({
      kind: 'out',
      message: 'O login está fora do ar agora. Seu progresso fica neste navegador.',
    });
  }
}

/** Vai para o Google e volta para a mesma tela (FR-1). */
export async function signIn(): Promise<void> {
  const here = window.location.href.split('?')[0] ?? window.location.href;
  const client = await authClient();
  await client.signIn.social({ provider: 'google', callbackURL: here, errorCallbackURL: here });
}

/** Sai: revoga a sessão no servidor e limpa o progresso deste navegador (FR-9). */
export async function signOut(): Promise<void> {
  const client = await authClient();
  try {
    await client.signOut();
  } finally {
    logout();
  }
}

/** Apaga a conta e tudo dela (FR-10). false se o servidor não confirmou. */
export async function deleteAccount(): Promise<boolean> {
  if (!(await deleteAccountRequest())) return false;
  logout('Conta apagada.');
  return true;
}

/** O "zerar" da trilha: logado, zera a conta também (FR-8). false se a conta não zerou. */
export async function resetAll(): Promise<boolean> {
  if (state.kind !== 'in') {
    resetProgress();
    return true;
  }
  if (!(await resetAccountProgress())) return false;
  resetProgress();
  return true;
}
