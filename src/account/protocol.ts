/**
 * O contrato entre a página e a API da conta (PRD login §11 Data & contracts).
 * Só tipos, limites e a limpeza do progresso local: o servidor e o navegador importam daqui.
 */
import { stepCountOf } from '../lessons/catalog.js';

export interface LessonProgress {
  seen: number[];
  done: boolean;
  challenge?: boolean;
}

/** O mesmo formato de mllab:progress no navegador e de GET/POST /api/progress. */
export type Progress = Record<string, LessonProgress>;

export const ACCOUNT_LIMITS = {
  /** Corpo do POST /api/progress: 19 aulas com todos os passos cabem em ~2 KB. */
  body: 16 * 1024,
} as const;

/** União de dois progressos: passos somam, concluída e desafio nunca voltam (a mesma regra do servidor). */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const out: Progress = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[id];
    const y = b[id];
    const seen = [...new Set([...(x?.seen ?? []), ...(y?.seen ?? [])])].sort((m, n) => m - n);
    const challenge = x?.challenge === true || y?.challenge === true;
    out[id] = {
      seen,
      done: x?.done === true || y?.done === true,
      ...(challenge ? { challenge: true } : {}),
    };
  }
  return out;
}

/**
 * O progresso local só com o que o servidor aceita: aulas que existem e passos dentro da aula.
 * Um navegador com dados antigos (aula removida, passo a mais) não trava a sincronização.
 */
export function sanitizeProgress(p: Progress): Progress {
  const out: Progress = {};
  for (const [id, lp] of Object.entries(p)) {
    const steps = stepCountOf(id);
    if (steps === undefined || typeof lp !== 'object' || lp === null) continue;
    const seen = Array.isArray(lp.seen)
      ? [...new Set(lp.seen)]
          .filter((s) => Number.isInteger(s) && s >= 0 && s <= steps)
          .sort((a, b) => a - b)
      : [];
    out[id] = {
      seen,
      done: lp.done === true,
      ...(lp.challenge === true ? { challenge: true } : {}),
    };
  }
  return out;
}
