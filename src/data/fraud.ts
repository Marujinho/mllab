/**
 * Aula 8: transações de cartão simuladas de um banco. Cada uma tem o rótulo verdadeiro
 * (fraude ou não), a nota do modelo do banco (probabilidade de fraude), o valor, a hora e se
 * foi online. O mesmo gerador está em Python (src/lessons/py/l8.ts), com as contas na mesma
 * ordem, então o laboratório e o código da aula mostram as mesmas transações.
 */
import { parkMiller, round } from './rng';

export interface Transaction {
  fraud: boolean;
  /** Nota do modelo do banco: a probabilidade de ser fraude, de 0,001 a 0,999. */
  score: number;
  /** Valor da compra, em R$. */
  amount: number;
  hour: number;
  online: boolean;
}

export const FRAUD_SEED = 37;
export const FRAUD_N = 1000;
/** Quanto custa cada cliente bloqueado à toa: ligação na central, cartão travado, risco de ir embora. */
export const COST_FALSE_POSITIVE = 60;

export function generateTransactions(n = FRAUD_N, seed = FRAUD_SEED): Transaction[] {
  const g = parkMiller(seed);
  const out: Transaction[] = [];
  for (let i = 0; i < n; i++) {
    const fraud = g.next() < 0.015;
    const odd = g.next() < 0.06; // compra legítima, mas fora do padrão (viagem, presente)
    const z = g.normal();
    const raw = fraud ? 0.62 + 0.2 * z : odd ? 0.4 + 0.15 * z : 0.08 + 0.1 * z;
    const score = round(Math.min(0.999, Math.max(0.001, raw)), 3);
    const u = g.next();
    const amount = fraud ? round(200 + 1600 * u, 2) : round(10 + 390 * u, 2);
    const hour = Math.floor(g.next() * 24);
    const online = g.next() < (fraud ? 0.8 : 0.35);
    out.push({ fraud, score, amount, hour, online });
  }
  return out;
}

export interface Confusion {
  /** Verdadeiro positivo: era fraude e bloqueamos. */
  tp: number;
  /** Falso positivo: cliente honesto bloqueado. */
  fp: number;
  /** Falso negativo: fraude que passou. */
  fn: number;
  /** Verdadeiro negativo: cliente honesto liberado. */
  tn: number;
}

/** Conta a matriz de confusão. Se os tamanhos diferirem, usa o menor. */
export function confusion(actual: boolean[], predicted: boolean[]): Confusion {
  const c: Confusion = { tp: 0, fp: 0, fn: 0, tn: 0 };
  const n = Math.min(actual.length, predicted.length);
  for (let i = 0; i < n; i++) {
    const a = actual[i];
    const p = predicted[i];
    if (a && p) c.tp++;
    else if (p) c.fp++;
    else if (a) c.fn++;
    else c.tn++;
  }
  return c;
}

/** O banco bloqueia quando a nota é maior ou igual ao limiar. */
export function confusionAt(txs: Transaction[], threshold: number): Confusion {
  return confusion(
    txs.map((t) => t.fraud),
    txs.map((t) => t.score >= threshold),
  );
}

const total = (c: Confusion) => c.tp + c.fp + c.fn + c.tn;

/** Fração de acertos. Sem transações, 0. */
export const accuracy = (c: Confusion) => (total(c) === 0 ? 0 : (c.tp + c.tn) / total(c));
/** Dos que bloqueei, quantos eram fraude? Sem nenhum bloqueio, 0 (como o scikit-learn). */
export const precision = (c: Confusion) => (c.tp + c.fp === 0 ? 0 : c.tp / (c.tp + c.fp));
/** Das fraudes, quantas peguei? Sem nenhuma fraude, 0. */
export const recall = (c: Confusion) => (c.tp + c.fn === 0 ? 0 : c.tp / (c.tp + c.fn));

/** Prejuízo em R$: cada fraude que passa custa costFn; cada bloqueio à toa, costFp. */
export const cost = (c: Confusion, costFn: number, costFp: number) => c.fn * costFn + c.fp * costFp;

/** Valor médio das fraudes, arredondado para reais. Sem fraudes, 0. */
export function meanFraudAmount(txs: Transaction[]): number {
  let s = 0;
  let k = 0;
  for (const t of txs) {
    if (t.fraud) {
      s += t.amount;
      k++;
    }
  }
  return k === 0 ? 0 : round(s / k);
}

export interface ThresholdRow {
  threshold: number;
  confusion: Confusion;
  precision: number;
  recall: number;
  cost: number;
}

/** Varre os limiares 0, 1/steps, …, 1 (as mesmas contas i/100 do Python). */
export function sweep(txs: Transaction[], costFn: number, costFp: number, steps = 100): ThresholdRow[] {
  const rows: ThresholdRow[] = [];
  for (let i = 0; i <= steps; i++) {
    const threshold = i / steps;
    const c = confusionAt(txs, threshold);
    rows.push({ threshold, confusion: c, precision: precision(c), recall: recall(c), cost: cost(c, costFn, costFp) });
  }
  return rows;
}

/** O limiar mais barato (o primeiro, em caso de empate). Lista vazia, null. */
export function cheapest(rows: ThresholdRow[]): ThresholdRow | null {
  let best: ThresholdRow | null = null;
  for (const r of rows) if (!best || r.cost < best.cost) best = r;
  return best;
}

/** Quantas transações caem em cada faixa de nota, separando honestas e fraudes. */
export function scoreHistogram(txs: Transaction[], bins: number): { legit: number[]; fraud: number[] } {
  const legit = new Array<number>(Math.max(0, bins)).fill(0);
  const fraud = new Array<number>(Math.max(0, bins)).fill(0);
  if (bins <= 0) return { legit, fraud };
  for (const t of txs) {
    const b = Math.min(bins - 1, Math.max(0, Math.floor(t.score * bins)));
    const arr = t.fraud ? fraud : legit;
    arr[b] = (arr[b] ?? 0) + 1;
  }
  return { legit, fraud };
}

export const TRANSACTIONS = generateTransactions();
export const FRAUD_COUNT = TRANSACTIONS.filter((t) => t.fraud).length;
/** Cada fraude que passa custa, em média, o valor da compra. */
export const COST_FALSE_NEGATIVE = meanFraudAmount(TRANSACTIONS);
export const SWEEP = sweep(TRANSACTIONS, COST_FALSE_NEGATIVE, COST_FALSE_POSITIVE);
