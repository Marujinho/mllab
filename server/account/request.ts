import { stepCountOf } from '../../src/lessons/catalog.js';
import type { Progress } from '../../src/account/protocol.js';
import { Refusal } from '../guard.js';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const FIELDS = new Set(['seen', 'done', 'challenge']);

/**
 * Valida o corpo do POST /api/progress contra o curso (FR-6, A05, A08): só aulas que existem,
 * passos inteiros e únicos dentro da aula, nenhum campo a mais. Nunca aceita id de usuário.
 */
export function parseProgress(body: unknown): Progress {
  if (!isObject(body)) throw new Refusal(400, 'progresso inválido');
  const out: Progress = {};
  for (const [id, v] of Object.entries(body)) {
    const steps = stepCountOf(id);
    if (steps === undefined) throw new Refusal(400, 'aula desconhecida');
    if (!isObject(v)) throw new Refusal(400, 'progresso da aula inválido');
    for (const k of Object.keys(v))
      if (!FIELDS.has(k)) throw new Refusal(400, 'campo desconhecido');
    const { seen, done, challenge } = v;
    if (!Array.isArray(seen)) throw new Refusal(400, 'seen inválido');
    if (seen.length > steps + 1) throw new Refusal(400, 'seen inválido');
    for (const s of seen)
      if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s > steps)
        throw new Refusal(400, 'passo inválido');
    if (new Set(seen).size !== seen.length) throw new Refusal(400, 'passo repetido');
    if (typeof done !== 'boolean') throw new Refusal(400, 'done inválido');
    if (challenge !== undefined && typeof challenge !== 'boolean')
      throw new Refusal(400, 'challenge inválido');
    out[id] = {
      seen: [...(seen as number[])].sort((a, b) => a - b),
      done,
      ...(challenge ? { challenge: true } : {}),
    };
  }
  return out;
}

/** Corpo do DELETE /api/account: só { confirm: true } (FR-10). */
export function parseDeleteAccount(body: unknown): void {
  if (!isObject(body) || body.confirm !== true || Object.keys(body).length !== 1)
    throw new Refusal(400, 'confirmação ausente');
}
