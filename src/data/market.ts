/**
 * Aula 9: um ano de pregões de uma ação fictícia (no formato de uma ação tipo PETR4). O preço
 * anda ao acaso, ~2% por dia, com uma leve tendência que troca de fase a cada ~2 meses. O mesmo
 * gerador está em Python (src/lessons/py/l9.ts), com as contas na mesma ordem.
 */
import { parkMiller, round } from './rng';

export const MARKET_SEED = 277;
export const SHUFFLE_SEED = 278;
export const MARKET_N = 250;
export const START_PRICE = 36;
/** Tendência média por pregão em cada fase (alta, queda, …): seis fases de ~42 pregões. */
export const DRIFTS = [0.003, -0.003, 0.003, -0.003, 0.003, -0.003];
export const DAILY_VOL = 0.02;
/** Os últimos 60 pregões (~3 meses) ficam para teste. */
export const TEST_DAYS = 60;

/** Datas de pregão (segunda a sexta, sem feriados), como pd.bdate_range. */
export function tradingDays(startIso: string, n: number): string[] {
  const out: string[] = [];
  const d = new Date(`${startIso}T00:00:00Z`);
  while (out.length < n) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Fechamentos diários em R$, arredondados para centavos. */
export function generatePrices(n = MARKET_N, seed = MARKET_SEED, start = START_PRICE, drifts = DRIFTS): number[] {
  const g = parkMiller(seed);
  const out: number[] = [];
  let p = start;
  const L = drifts.length;
  for (let i = 0; i < n; i++) {
    const drift = L === 0 ? 0 : (drifts[Math.floor((i * L) / n)] ?? 0);
    p = round(p * (1 + drift + DAILY_VOL * g.normal()), 2);
    out.push(p);
  }
  return out;
}

/** Variação percentual de um dia para o outro (pct_change); o primeiro dia não tem. */
export function pctChange(xs: number[]): (number | null)[] {
  return xs.map((x, i) => {
    const prev = i > 0 ? xs[i - 1] : undefined;
    return prev === undefined || prev === 0 ? null : x / prev - 1;
  });
}

/** Média móvel dos últimos w dias, incluindo hoje (rolling(w).mean()); null sem histórico. */
export function rollingMean(xs: number[], w: number): (number | null)[] {
  return xs.map((_, i) => {
    if (w <= 0 || i < w - 1) return null;
    let s = 0;
    for (let j = i - w + 1; j <= i; j++) s += xs[j] ?? 0;
    return s / w;
  });
}

/** Desvio padrão amostral (ddof = 1) dos últimos w valores, como rolling(w).std(). */
export function rollingStd(xs: (number | null)[], w: number): (number | null)[] {
  return xs.map((_, i) => {
    if (w < 2 || i < w - 1) return null;
    const win: number[] = [];
    for (let j = i - w + 1; j <= i; j++) {
      const v = xs[j];
      if (v === null || v === undefined) return null;
      win.push(v);
    }
    const m = win.reduce((s, v) => s + v, 0) / w;
    return Math.sqrt(win.reduce((s, v) => s + (v - m) ** 2, 0) / (w - 1));
  });
}

export interface MarketRow {
  /** Índice do pregão na série. */
  t: number;
  /** Retorno do último pregão (hoje contra ontem). */
  ret: number;
  /** Preço contra a média de 5 dias, em fração (0,02 = 2% acima). */
  mm5: number;
  /** Preço contra a média de 20 dias. */
  mm20: number;
  /** Volatilidade: desvio dos retornos dos últimos 20 pregões. */
  vol: number;
  /** O retorno de amanhã: é o que queremos prever, nunca uma feature. */
  next: number;
  /** O rótulo: subiu amanhã? */
  up: boolean;
}

/** Monta a tabela de features (só passado) e rótulo (amanhã). Dias sem histórico ou sem amanhã ficam de fora. */
export function buildDataset(prices: number[]): MarketRow[] {
  const ret = pctChange(prices);
  const m5 = rollingMean(prices, 5);
  const m20 = rollingMean(prices, 20);
  const vol = rollingStd(ret, 20);
  const rows: MarketRow[] = [];
  prices.forEach((p, t) => {
    const r = ret[t];
    const a = m5[t];
    const b = m20[t];
    const v = vol[t];
    const nx = ret[t + 1];
    if (r == null || a == null || b == null || v == null || nx == null) return;
    rows.push({ t, ret: r, mm5: p / a - 1, mm20: p / b - 1, vol: v, next: nx, up: nx > 0 });
  });
  return rows;
}

export type FeatureName = 'ret' | 'mm5' | 'mm20' | 'vol' | 'next';
export const FEATURES: FeatureName[] = ['ret', 'mm5', 'mm20', 'vol'];
/** O bug: o retorno de amanhã entra como feature. */
export const LEAKY_FEATURES: FeatureName[] = [...FEATURES, 'next'];

export interface Split {
  train: number[];
  test: number[];
}

/** Treino = o passado, teste = os últimos nTest dias. */
export function timeSplit(n: number, nTest: number): Split {
  const k = Math.max(0, n - Math.max(0, nTest));
  return { train: range(0, k), test: range(k, n) };
}

/** Embaralha os dias (Fisher–Yates com o sorteio da aula) e sorteia nTest para teste. */
export function shuffledSplit(n: number, nTest: number, seed = SHUFFLE_SEED): Split {
  const g = parkMiller(seed);
  const idx = range(0, n);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.next() * (i + 1));
    const a = idx[i] ?? 0;
    idx[i] = idx[j] ?? 0;
    idx[j] = a;
  }
  const k = Math.min(n, Math.max(0, nTest));
  const asc = (a: number, b: number) => a - b;
  return { test: idx.slice(0, k).sort(asc), train: idx.slice(k).sort(asc) };
}

function range(a: number, b: number): number[] {
  return Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
}

export interface Scaler {
  mean: number[];
  scale: number[];
}

/** Média e desvio (populacional, como o StandardScaler) de cada coluna; desvio 0 vira 1. */
export function fitScaler(X: number[][]): Scaler {
  const d = X[0]?.length ?? 0;
  const n = X.length;
  const mean = new Array<number>(d).fill(0);
  const scale = new Array<number>(d).fill(1);
  if (n === 0) return { mean, scale };
  for (let j = 0; j < d; j++) {
    let s = 0;
    for (const row of X) s += row[j] ?? 0;
    const m = s / n;
    let q = 0;
    for (const row of X) q += ((row[j] ?? 0) - m) ** 2;
    const sd = Math.sqrt(q / n);
    mean[j] = m;
    scale[j] = sd === 0 ? 1 : sd;
  }
  return { mean, scale };
}

export const applyScaler = (s: Scaler, X: number[][]) =>
  X.map((row) => row.map((v, j) => (v - (s.mean[j] ?? 0)) / (s.scale[j] ?? 1)));

export interface Logistic {
  w: number[];
  b: number;
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/**
 * Regressão logística com penalidade L2 (a mesma do LogisticRegression(C=1) do scikit-learn),
 * resolvida pelo método de Newton: poucas iterações chegam ao mesmo ponto ótimo.
 */
export function fitLogistic(X: number[][], y: boolean[], C = 1, iters = 30): Logistic {
  const d = X[0]?.length ?? 0;
  const theta = new Array<number>(d + 1).fill(0); // pesos..., intercepto por último
  if (X.length === 0) return { w: theta.slice(0, d), b: 0 };
  for (let it = 0; it < iters; it++) {
    const grad = new Array<number>(d + 1).fill(0);
    const H = Array.from({ length: d + 1 }, () => new Array<number>(d + 1).fill(0));
    X.forEach((row, i) => {
      const x = [...row, 1];
      const p = sigmoid(x.reduce((s, v, j) => s + v * (theta[j] ?? 0), 0));
      const e = C * (p - (y[i] ? 1 : 0));
      const wgt = C * p * (1 - p);
      for (let a = 0; a <= d; a++) {
        const xa = x[a] ?? 0;
        grad[a] = (grad[a] ?? 0) + e * xa;
        const Ha = H[a];
        if (!Ha) continue;
        for (let b = 0; b <= d; b++) Ha[b] = (Ha[b] ?? 0) + wgt * xa * (x[b] ?? 0);
      }
    });
    for (let a = 0; a < d; a++) {
      grad[a] = (grad[a] ?? 0) + (theta[a] ?? 0);
      const Ha = H[a];
      if (Ha) Ha[a] = (Ha[a] ?? 0) + 1;
    }
    const step = solve(H, grad);
    let size = 0;
    for (let a = 0; a <= d; a++) {
      theta[a] = (theta[a] ?? 0) - (step[a] ?? 0);
      size = Math.max(size, Math.abs(step[a] ?? 0));
    }
    if (size < 1e-12) break;
  }
  return { w: theta.slice(0, d), b: theta[d] ?? 0 };
}

/** Resolve A·x = v por eliminação de Gauss com pivô parcial. */
function solve(A: number[][], v: number[]): number[] {
  const n = v.length;
  const M = A.map((row, i) => [...row, v[i] ?? 0]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]?.[c] ?? 0) > Math.abs(M[piv]?.[c] ?? 0)) piv = r;
    const top = M[piv];
    const cur = M[c];
    if (!top || !cur) continue;
    M[c] = top;
    M[piv] = cur;
    const pr = M[c] ?? [];
    const pv = pr[c] ?? 0;
    if (pv === 0) continue;
    for (let r = 0; r < n; r++) {
      const row = M[r];
      if (r === c || !row) continue;
      const f = (row[c] ?? 0) / pv;
      if (f === 0) continue;
      for (let k = c; k <= n; k++) row[k] = (row[k] ?? 0) - f * (pr[k] ?? 0);
    }
  }
  return M.map((row, i) => {
    const pv = row[i] ?? 0;
    return pv === 0 ? 0 : (row[n] ?? 0) / pv;
  });
}

export const predictLogistic = (m: Logistic, X: number[][]) =>
  X.map((row) => row.reduce((s, v, j) => s + v * (m.w[j] ?? 0), m.b) > 0);

/** Fração de acertos; listas vazias, 0. */
export function hitRate(pred: boolean[], actual: boolean[]): number {
  const n = Math.min(pred.length, actual.length);
  if (n === 0) return 0;
  let k = 0;
  for (let i = 0; i < n; i++) if (pred[i] === actual[i]) k++;
  return k / n;
}

export interface Evaluation {
  trainAcc: number;
  testAcc: number;
  /** Previsão para cada dia de teste, na ordem de split.test. */
  testPred: boolean[];
}

const pick = (rows: MarketRow[], idx: number[]) => idx.flatMap((i) => (rows[i] ? [rows[i]] : []));
const toX = (rows: MarketRow[], feats: FeatureName[]) => rows.map((r) => feats.map((f) => r[f]));

/** Padroniza com o treino, treina a logística e mede o acerto no treino e no teste. */
export function evaluate(rows: MarketRow[], split: Split, feats: FeatureName[] = FEATURES): Evaluation {
  const tr = pick(rows, split.train);
  const te = pick(rows, split.test);
  const sc = fitScaler(toX(tr, feats));
  const model = fitLogistic(applyScaler(sc, toX(tr, feats)), tr.map((r) => r.up));
  const trainPred = predictLogistic(model, applyScaler(sc, toX(tr, feats)));
  const testPred = predictLogistic(model, applyScaler(sc, toX(te, feats)));
  return {
    trainAcc: hitRate(trainPred, tr.map((r) => r.up)),
    testAcc: hitRate(testPred, te.map((r) => r.up)),
    testPred,
  };
}

/** Baseline "sempre sobe": acerta nos dias de alta. */
export const alwaysUp = (rows: MarketRow[], idx: number[]) => {
  const rs = pick(rows, idx);
  return hitRate(rs.map(() => true), rs.map((r) => r.up));
};

/** Baseline "repete ontem": se hoje subiu, aposta que amanhã sobe. */
export const repeatYesterday = (rows: MarketRow[], idx: number[]) => {
  const rs = pick(rows, idx);
  return hitRate(rs.map((r) => r.ret > 0), rs.map((r) => r.up));
};

export const PRICES = generatePrices();
export const DATES = tradingDays('2025-01-02', MARKET_N);
export const RETURNS = pctChange(PRICES);
export const MA5 = rollingMean(PRICES, 5);
export const MA20 = rollingMean(PRICES, 20);
export const VOL20 = rollingStd(RETURNS, 20);
export const ROWS = buildDataset(PRICES);
export const TIME_SPLIT = timeSplit(ROWS.length, TEST_DAYS);
export const SHUFFLED_SPLIT = shuffledSplit(ROWS.length, TEST_DAYS);
export const TIME_EVAL = evaluate(ROWS, TIME_SPLIT);
export const SHUFFLED_EVAL = evaluate(ROWS, SHUFFLED_SPLIT);
export const LEAK_EVAL = evaluate(ROWS, TIME_SPLIT, LEAKY_FEATURES);
export const ALWAYS_UP = alwaysUp(ROWS, TIME_SPLIT.test);
export const REPEAT_YESTERDAY = repeatYesterday(ROWS, TIME_SPLIT.test);
