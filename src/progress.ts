import { useSyncExternalStore } from 'react';
import { browserStorage } from './theme/theme';

const KEY = 'mllab:progress';
type Progress = Record<string, { seen: number[]; done: boolean; challenge?: boolean }>;

function read(): Progress {
  try {
    const raw = browserStorage()?.getItem(KEY);
    const v: unknown = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? (v as Progress) : {};
  } catch {
    return {};
  }
}

let cache = read();
const subs = new Set<() => void>();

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

export function markDone(lessonId: string) {
  const cur = cache[lessonId] ?? { seen: [], done: false };
  if (cur.done) return;
  write({ ...cache, [lessonId]: { ...cur, done: true } });
}

export function markChallenge(lessonId: string) {
  const cur = cache[lessonId] ?? { seen: [], done: false };
  if (cur.challenge) return;
  write({ ...cache, [lessonId]: { ...cur, challenge: true } });
}

export function resetProgress() {
  write({});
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
