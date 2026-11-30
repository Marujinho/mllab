import { useSyncExternalStore } from 'react';
import type { RunRequest, WorkerMessage } from './worker';

export type PyStatus = 'off' | 'loading' | 'ready' | 'running';

export interface RunResult {
  out: { err: boolean; text: string }[];
  error: string | null;
  images: string[];
  stopped?: boolean;
}

let worker: Worker | null = null;
let status: PyStatus = 'off';
let nextId = 1;
const pending = new Map<number, { resolve: (r: RunResult) => void; onLog?: (t: string) => void }>();
const subs = new Set<() => void>();

function setStatus(s: PyStatus) {
  status = s;
  subs.forEach((f) => f());
}

function ensureWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<WorkerMessage>) => {
    const m = e.data;
    if (m.type === 'status') {
      if (m.status === 'loading') {
        bootTimer ??= setTimeout(() => {
          bootTimer = null;
          stopPython(`${BOOT_HELP} (parou em: ${stage || 'início'})`);
        }, BOOT_TIMEOUT_MS);
      } else if (bootTimer) {
        clearTimeout(bootTimer);
        bootTimer = null;
      }
      setStatus(m.status === 'loading' ? 'loading' : pending.size ? 'running' : 'ready');
    } else if (m.type === 'log' && m.text.startsWith('stage:')) {
      stage = m.text === 'stage:import' ? 'baixando o Pyodide' : 'iniciando o núcleo';
      pending.get(m.id)?.onLog?.(m.text);
    } else if (m.type === 'log') {
      pending.get(m.id)?.onLog?.(m.text);
    } else {
      const p = pending.get(m.id);
      pending.delete(m.id);
      setStatus(pending.size ? 'running' : 'ready');
      p?.resolve({ out: m.out, error: m.error, images: m.images });
    }
  };
  const fail = (msg: string) => {
    pending.forEach((p) => p.resolve({ out: [], error: msg, images: [] }));
    pending.clear();
    w.terminate();
    if (worker === w) worker = null;
    setStatus('off');
  };
  w.onerror = (e) => {
    e.preventDefault();
    fail(`O worker do Python falhou: ${e.message || 'erro desconhecido'}`);
  };
  w.onmessageerror = () => fail('O worker do Python mandou uma mensagem ilegível.');
  worker = w;
  return w;
}

/** Se o núcleo não carregar nesse tempo, desiste em vez de ficar girando para sempre. */
const BOOT_TIMEOUT_MS = 90_000;
let bootTimer: ReturnType<typeof setTimeout> | null = null;
let stage = '';

export const BOOT_HELP =
  'O Python não carregou neste ambiente. Se você está na versão publicada, o visualizador pode estar bloqueando o download do Pyodide: rode o projeto localmente com pnpm dev.';

/** Roda um trecho de Python (e, se houver, o teste dele) no worker. */
export function runPython(
  code: string,
  opts: { test?: string; onLog?: (t: string) => void } = {},
): Promise<RunResult> {
  const w = ensureWorker();
  const id = nextId++;
  if (status !== 'loading') setStatus('running');
  const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  return new Promise((resolve) => {
    pending.set(id, { resolve, ...(opts.onLog ? { onLog: opts.onLog } : {}) });
    const req: RunRequest = { id, code, theme, ...(opts.test ? { test: opts.test } : {}) };
    w.postMessage(req);
  });
}

/** Para um código que não termina: derruba o worker. O próximo Rodar recarrega o Python. */
export function stopPython(reason?: string) {
  worker?.terminate();
  worker = null;
  if (bootTimer) {
    clearTimeout(bootTimer);
    bootTimer = null;
  }
  pending.forEach((p) =>
    p.resolve(reason ? { out: [], error: reason, images: [] } : { out: [], error: null, images: [], stopped: true }),
  );
  pending.clear();
  setStatus('off');
}

export function usePyStatus(): PyStatus {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => status,
  );
}
