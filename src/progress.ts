import { useSyncExternalStore } from 'react';
import { sanitizeProgress, type Progress } from './account/protocol';
import { browserStorage } from './theme/theme';

const KEY = 'mllab:progress';

function read(): Progress {
  try {
    const raw = browserStorage()?.getItem(KEY);
    const v: unknown = raw ? JSON.parse(raw) : {};
    // Dado velho ou corrompido (aula sem `seen`, passo fora da aula) não derruba a trilha.
    return v && typeof v === 'object' && !Array.isArray(v) ? sanitizeProgress(v as Progress) : {};
  } catch {
    return {};
  }
}

let cache = read();
const subs = new Set<() => void>();

// Outra aba mudou o progresso (login, sair, zerar): esta acompanha, para não reenviar dados velhos.
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    cache = read();
    subs.forEach((f) => f());
  });

function write(next: Progress) {
  cache = next;
  try {
    browserStorage()?.setItem(KEY, JSON.stringify(next));
  } catch {
    // Só nesta visita.
  }
  subs.forEach((f) => f());
}

export function markSeen(lessonId: string, step: number) {
  const cur = cache[lessonId] ?? { seen: [], done: false };
  if (cur.seen.includes(step)) return;
  write({ ...cache, [lessonId]: { ...cur, seen: [...cur.seen, step] } });
}

/** Devolve true só quando a aula passa de não concluída para concluída. */
export function markDone(lessonId: string): boolean {
  const cur = cache[lessonId] ?? { seen: [], done: false };
  if (cur.done) return false;
  write({ ...cache, [lessonId]: { ...cur, done: true } });
  return true;
}

export function markChallenge(lessonId: string) {
  const cur = cache[lessonId] ?? { seen: [], done: false };
  if (cur.challenge) return;
  write({ ...cache, [lessonId]: { ...cur, challenge: true } });
}

export function resetProgress() {
  write({});
}

/** O progresso como está agora (o sincronizador da conta lê daqui). */
export function currentProgress(): Progress {
  return cache;
}

/** Troca o progresso inteiro pelo da conta, já unido ao local (login, FR-4/FR-5). */
export function replaceProgress(next: Progress) {
  write(next);
}

/** Avisa a cada mudança do progresso; devolve a função que para de avisar. */
export function onProgressChange(fn: () => void): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => cache,
  );
}
