import { mergeProgress, sanitizeProgress, type Progress } from './protocol';

export interface SyncDeps {
  fetch: typeof fetch;
  /** O progresso local agora. */
  getLocal: () => Progress;
  /** Troca o progresso local (e a tela) pelo unido. */
  replace: (p: Progress) => void;
  /** Avisa a cada mudança local; devolve como parar. */
  onChange: (fn: () => void) => () => void;
  /** Sessão expirou ou a conta sumiu: o app volta para deslogado. */
  onUnauthorized?: () => void;
  debounceMs?: number;
}

export interface Sync {
  /** Envia já (sem esperar o debounce). Resolve depois da resposta, com ou sem sucesso. */
  flush: () => Promise<void>;
  /** Para de sincronizar; resolve quando o envio em andamento (se houver) terminar. */
  stop: () => Promise<void>;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Logado, o progresso local vai inteiro para POST /api/progress, que une com o da conta e devolve o
 * resultado. Na largada (login ou carga), depois de cada mudança (com debounce) e em nova tentativa
 * quando a anterior falhou. Falha de rede não perde nada: o local fica e vai na próxima (FR-14).
 */
export function startSync(deps: SyncDeps): Sync {
  const wait = deps.debounceMs ?? 800;
  let stopped = false;
  let applying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | null = null;
  let again = false;
  /** Há mudança local que a conta ainda não recebeu. */
  let dirty = true;

  const send = async (): Promise<void> => {
    dirty = false;
    const sent = sanitizeProgress(deps.getLocal());
    let r: Response;
    try {
      r = await deps.fetch('/api/progress', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sent),
      });
    } catch {
      dirty = true;
      return; // Sem rede: tenta na próxima mudança ou carga.
    }
    if (stopped) return;
    if (r.status === 401) {
      void stop();
      deps.onUnauthorized?.();
      return;
    }
    if (!r.ok) {
      dirty = true;
      return;
    }
    let body: unknown;
    try {
      body = await r.json();
    } catch {
      return;
    }
    if (stopped || !isObject(body)) return;
    // O que mudou aqui enquanto o pedido ia e voltava também fica (e vai no próximo envio).
    const merged = mergeProgress(sanitizeProgress(body as Progress), deps.getLocal());
    applying = true;
    try {
      deps.replace(merged);
    } finally {
      applying = false;
    }
  };

  /** Envia agora; se já há um envio indo, manda de novo quando ele voltar (houve mudança no meio). */
  const kick = (): Promise<void> => {
    if (stopped) return Promise.resolve();
    if (timer) clearTimeout(timer);
    timer = undefined;
    if (inFlight) {
      again = true;
      return inFlight;
    }
    inFlight = send().finally(() => {
      inFlight = null;
      if (again && !stopped) {
        again = false;
        void kick();
      }
    });
    return inFlight;
  };

  /** Espera o envio em andamento, ou envia o pendente agora. */
  const flush = (): Promise<void> => inFlight ?? (dirty ? kick() : Promise.resolve());

  const unsubscribe = deps.onChange(() => {
    if (applying || stopped) return;
    dirty = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void kick(), wait);
  });

  function stop(): Promise<void> {
    stopped = true;
    if (timer) clearTimeout(timer);
    unsubscribe();
    return inFlight ?? Promise.resolve();
  }

  void kick();
  return { flush, stop };
}

/** O "zerar" logado (FR-8): zera a conta; o local só zera se a conta zerou. */
export async function resetAccountProgress(fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await fetchFn('/api/progress', { method: 'DELETE', credentials: 'same-origin' });
    return r.ok;
  } catch {
    return false;
  }
}

/** Apaga a conta (FR-10). 'stale': o servidor pede login recente antes de apagar. */
export async function deleteAccountRequest(
  fetchFn: typeof fetch = fetch,
): Promise<'ok' | 'stale' | 'error'> {
  try {
    const r = await fetchFn('/api/account', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true }),
    });
    if (r.status === 204) return 'ok';
    return r.status === 403 ? 'stale' : 'error';
  } catch {
    return 'error';
  }
}

/** Há login neste site? Só um JSON { login: true } liga; 404, HTML (build estático) ou rede → não (FR-13). */
export async function fetchAccountConfig(fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await fetchFn('/api/config', { credentials: 'same-origin', cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('application/json')) return false;
    const body: unknown = await r.json();
    return isObject(body) && body.login === true;
  } catch {
    return false;
  }
}
