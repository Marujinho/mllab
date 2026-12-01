import type { ChatRequest, TutorErrorCode, TutorEvent, TutorStatus } from './protocol';

const BASE = '/__mllab/tutor/';

/** O status do tutor, ou null quando não há servidor local (versão estática, rede). */
export async function fetchStatus(fetchFn: typeof fetch = fetch): Promise<TutorStatus | null> {
  try {
    const r = await fetchFn(`${BASE}status`, { credentials: 'same-origin', cache: 'no-store' });
    if (!r.ok) return null;
    const body: unknown = await r.json();
    if (!isObject(body)) return null;
    const { subscription, api, model } = body;
    if (typeof subscription !== 'boolean' || typeof api !== 'boolean' || typeof model !== 'string') return null;
    return { subscription, api, model };
  } catch {
    return null;
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const ERROR_CODES: readonly TutorErrorCode[] = ['auth', 'rate_limit', 'overloaded', 'timeout', 'network', 'refusal', 'unknown'];
const isErrorCode = (v: unknown): v is TutorErrorCode => ERROR_CODES.some((c) => c === v);

function toEvent(data: string): TutorEvent | null {
  let v: unknown;
  try {
    v = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObject(v)) return null;
  if (v.type === 'start') return { type: 'start' };
  if (v.type === 'delta') return typeof v.text === 'string' ? { type: 'delta', text: v.text } : null;
  if (v.type === 'done') return { type: 'done', interrupted: v.interrupted === true };
  if (v.type === 'error') return { type: 'error', code: isErrorCode(v.code) ? v.code : 'unknown' };
  return null;
}

/** Lê SSE em pedaços: um evento pode chegar partido entre dois chunks. */
export function sseParser(): (chunk: string) => TutorEvent[] {
  let buf = '';
  return (chunk) => {
    buf += chunk.replace(/\r\n/g, '\n');
    const out: TutorEvent[] = [];
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = block
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      const e = data ? toEvent(data) : null;
      if (e) out.push(e);
    }
    return out;
  };
}

/** Recusa antes do stream (409, 413…): a razão que o servidor deu. */
export class TutorHttpError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(reason);
  }
}

/** Manda a pergunta e entrega cada evento do stream. Abortar o sinal para a resposta (FR-17). */
export async function streamChat(
  req: ChatRequest,
  onEvent: (e: TutorEvent) => void,
  signal: AbortSignal,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const r = await fetchFn(`${BASE}chat`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  });
  if (!r.ok || !r.body) {
    const body: unknown = await r.json().catch(() => null);
    const reason = isObject(body) && typeof body.error === 'string' ? body.error : `erro ${String(r.status)}`;
    throw new TutorHttpError(r.status, reason);
  }
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  const parse = sseParser();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    for (const e of parse(value)) onEvent(e);
  }
}
