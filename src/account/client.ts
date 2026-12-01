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

/** Encerra o modo logado. `clearLocal`: limpa o progresso deste navegador (sair, apagar conta). */
function logout(message?: string, clearLocal = true) {
  void sync?.stop();
  sync = null;
  // Computador compartilhado: a próxima pessoa não vê o progresso desta (FR-9).
  if (clearLocal) resetProgress();
  set({ kind: 'out', ...(message ? { message } : {}) });
}

function startAccountSync() {
  void sync?.stop();
  sync = startSync({
    fetch: (input, init) => fetch(input, init),
    getLocal: currentProgress,
    replace: replaceProgress,
    onChange: onProgressChange,
    // Sessão expirou ou foi revogada: volta a deslogado sem perder o progresso local (A10).
    onUnauthorized: () => logout('Sua sessão terminou. Entre de novo para salvar na conta.', false),
  });
}

/** Tira ?error= da barra de endereço depois de ler (não reaparece ao recarregar). */
function takeLoginError(): string | null {
  const url = new URL(window.location.href);
  const error = url.searchParams.get('error');
  if (error === null) return null;
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  window.history.replaceState(window.history.state, '', url);
  return error;
}

let started: Promise<void> | null = null;

/** Na carga da página (uma vez): descobre se há login e se há sessão; logado, junta e sincroniza. */
export function initAccount(): Promise<void> {
  return (started ??= loadAccount());
}

async function loadAccount(): Promise<void> {
  if (!(await fetchAccountConfig())) return set({ kind: 'off' });
  const error = takeLoginError();
  const down = 'O login está fora do ar agora. Seu progresso fica neste navegador.';
  try {
    const client = await authClient();
    const { data, error: failed } = await client.getSession();
    if (failed && failed.status !== 401) return set({ kind: 'out', message: down });
    if (!data)
      return set({
        kind: 'out',
        ...(error ? { message: 'Não deu para entrar com o Google. Tente de novo.' } : {}),
      });
    set({ kind: 'in', name: data.user.name });
    startAccountSync();
  } catch {
    set({ kind: 'out', message: down });
  }
}

/** Vai para o Google e volta para a mesma tela, com a aula no hash (FR-1). */
export async function signIn(): Promise<boolean> {
  const url = new URL(window.location.href);
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  const here = url.toString();
  try {
    const client = await authClient();
    const { error } = await client.signIn.social({
      provider: 'google',
      callbackURL: here,
      errorCallbackURL: here,
    });
    // Sucesso redireciona para o Google; erro volta aqui, sem redirecionar.
    return !error;
  } catch {
    return false;
  }
}

/** Sai: revoga a sessão no servidor e limpa o progresso deste navegador (FR-9). */
export async function signOut(): Promise<boolean> {
  const client = await authClient();
  try {
    const { error } = await client.signOut();
    // Sem confirmação do servidor a sessão continua valendo: não finge que saiu.
    if (error) return false;
  } catch {
    return false;
  }
  logout();
  return true;
}

/** Apaga a conta e tudo dela (FR-10). */
export async function deleteAccount(): Promise<'ok' | 'stale' | 'error'> {
  const result = await deleteAccountRequest();
  if (result === 'ok') logout('Conta apagada.');
  return result;
}

/** O "zerar" da trilha: logado, zera a conta também (FR-8). false se a conta não zerou. */
export async function resetAll(): Promise<boolean> {
  // Ainda descobrindo a sessão: espera, senão zera só o local e a conta traz tudo de volta.
  await initAccount();
  if (state.kind !== 'in') {
    resetProgress();
    return true;
  }
  // Para o sync e espera o envio em andamento: senão ele chega depois e desfaz o zerar.
  await sync?.stop();
  sync = null;
  const ok = await resetAccountProgress();
  if (ok) resetProgress();
  startAccountSync();
  return ok;
}
