/**
 * Aula 5: pedidos de um app de delivery (dados simulados, como os de um app tipo iFood).
 * Os dados vêm "sujos" de propósito: bairro escrito de jeitos diferentes, distância em metros
 * em alguns pedidos, tempo de preparo faltando e um pedido esquecido (600 min).
 */
export interface Order {
  /** Distância do restaurante; em alguns pedidos veio em metros. */
  distance: number;
  district: string;
  /** Hora do pedido (0–23). */
  hour: number;
  rain: boolean;
  items: number;
  /** Tempo de preparo em minutos; null quando o restaurante não informou. */
  prep: number | null;
  /** O alvo: minutos até a entrega. */
  minutes: number;
}

const o = (
  distance: number,
  district: string,
  hour: number,
  rain: 0 | 1,
  items: number,
  prep: number | null,
  minutes: number,
): Order => ({ distance, district, hour, rain: rain === 1, items, prep, minutes });

export const ORDERS: Order[] = [
  o(2.4, 'Moema', 21, 1, 3, 26, 50),
  o(6.6, 'pinheiros ', 19, 1, 4, 12, 48),
  o(4.8, 'Santana', 12, 0, 2, null, 58),
  o(4.0, 'Tatuapé', 22, 0, 4, 25, 51),
  o(4.2, 'moema', 20, 1, 5, 24, 59),
  o(7.3, 'Pinheiros', 19, 0, 1, 13, 39),
  o(7000, 'Santana', 20, 1, 2, 16, 62),
  o(4.0, 'Tatuapé', 12, 1, 1, null, 42),
  o(1.6, 'Moema', 19, 0, 1, 16, 28),
  o(6.9, 'PINHEIROS', 12, 0, 5, 27, 55),
  o(1.9, 'Santana', 12, 1, 5, 32, 63),
  o(6.8, 'Tatuapé', 22, 0, 4, null, 52),
  o(2.0, 'Moema', 19, 1, 3, 13, 600),
  o(3.9, 'Pinheiros', 20, 0, 1, 18, 34),
  o(7.5, 'Santana', 19, 0, 5, null, 73),
  o(4.6, 'Tatuapé', 18, 0, 5, 26, 46),
  o(7.1, 'Moema', 19, 0, 3, null, 51),
  o(5.2, 'Pinheiros', 18, 0, 1, 17, 37),
  o(3.3, 'santana', 12, 0, 2, 22, 52),
  o(4300, 'Tatuapé', 12, 0, 4, 24, 45),
  o(1.8, 'Moema', 19, 1, 3, 23, 53),
  o(3.6, 'Pinheiros', 19, 0, 1, 20, 28),
  o(3.0, 'Santana', 11, 0, 5, 15, 46),
  o(4.8, 'Tatuapé', 21, 0, 1, 18, 40),
];

/** Os 18 primeiros pedidos são o treino; os 6 mais recentes ficam para teste. */
export const TRAIN_SIZE = 18;
/** Acima disso o pedido foi esquecido: não é um tempo de entrega de verdade. */
export const OUTLIER_MIN = 180;
/** Acima disso a distância só pode estar em metros. */
export const METERS_OVER = 100;

/** O que há de errado em cada pedido, para o passo 1. */
export type Problem = 'texto' | 'unidade' | 'faltante' | 'outlier';

export const cleanText = (s: string) => s.trim().toLowerCase();

export function problemsOf(order: Order): Problem[] {
  const p: Problem[] = [];
  if (order.district !== titleCase(cleanText(order.district))) p.push('texto');
  if (order.distance > METERS_OVER) p.push('unidade');
  if (order.prep === null) p.push('faltante');
  if (order.minutes > OUTLIER_MIN) p.push('outlier');
  return p;
}

/** "tatuapé" → "Tatuapé": a forma de exibir depois da limpeza. */
export function titleCase(s: string): string {
  return s.replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());
}

export function median(v: number[]): number {
  if (v.length === 0) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] ?? NaN) : ((s[m - 1] ?? NaN) + (s[m] ?? NaN)) / 2;
}

export const mean = (v: number[]) => (v.length === 0 ? NaN : v.reduce((s, x) => s + x, 0) / v.length);

/** Erro absoluto médio: em média, quantos minutos a previsão erra. */
export function mae(pred: number[], y: number[]): number {
  if (y.length === 0) return NaN;
  let s = 0;
  y.forEach((v, i) => {
    s += Math.abs((pred[i] ?? NaN) - v);
  });
  return s / y.length;
}

/** Resolve A·x = b por eliminação de Gauss com pivô parcial; null se A for singular. */
export function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i] ?? 0]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]?.[c] ?? 0) > Math.abs(M[p]?.[c] ?? 0)) p = r;
    const pivotRow = M[p];
    if (!pivotRow || Math.abs(pivotRow[c] ?? 0) < 1e-10) return null;
    [M[c], M[p]] = [pivotRow, M[c] ?? pivotRow];
    const piv = pivotRow[c] ?? 1;
    for (let r = 0; r < n; r++) {
      const row = M[r];
      if (r === c || !row) continue;
      const f = (row[c] ?? 0) / piv;
      if (f === 0) continue;
      for (let k = c; k <= n; k++) row[k] = (row[k] ?? 0) - f * (pivotRow[k] ?? 0);
    }
  }
  return M.map((row, i) => (row[n] ?? 0) / (row[i] ?? 1));
}

/**
 * Mínimos quadrados com várias features (equações normais): (XᵀX)·β = Xᵀy.
 * Devolve [intercepto, peso de cada coluna]. Se XᵀX for singular (colunas repetidas),
 * soma um ridge minúsculo na diagonal dos pesos para ainda ter uma resposta.
 */
export function fitLinear(X: number[][], y: number[]): number[] {
  const cols = (X[0]?.length ?? 0) + 1;
  const rows = X.map((r) => [1, ...r]);
  const XtX = Array.from({ length: cols }, (_, i) =>
    Array.from({ length: cols }, (_, j) => rows.reduce((s, r) => s + (r[i] ?? 0) * (r[j] ?? 0), 0)),
  );
  const Xty = Array.from({ length: cols }, (_, i) => rows.reduce((s, r, k) => s + (r[i] ?? 0) * (y[k] ?? 0), 0));
  const exact = solveLinear(XtX, Xty);
  if (exact) return exact;
  const ridged = XtX.map((row, i) => row.map((v, j) => (i === j && i > 0 ? v + 1e-6 : v)));
  return solveLinear(ridged, Xty) ?? Array.from({ length: cols }, () => 0);
}

export const predict = (beta: number[], X: number[][]) =>
  X.map((r) => r.reduce((s, v, j) => s + v * (beta[j + 1] ?? 0), beta[0] ?? 0));

export type Missing = 'drop' | 'median';
export type DistrictCoding = 'none' | 'codes' | 'onehot';

export interface PrepOptions {
  /** Converte distâncias em metros (> 100) para km. */
  fixUnits: boolean;
  missing: Missing;
  /** Tira do treino os pedidos acima de 180 min. */
  removeOutlier: boolean;
  district: DistrictCoding;
  /** strip + lower no bairro antes de codificar. */
  fixText: boolean;
}

export const RAW: PrepOptions = { fixUnits: false, missing: 'drop', removeOutlier: false, district: 'none', fixText: false };
export const CLEAN: PrepOptions = { fixUnits: true, missing: 'median', removeOutlier: true, district: 'onehot', fixText: true };

export interface Prepared {
  columns: string[];
  trainX: number[][];
  trainY: number[];
  testX: number[][];
  testY: number[];
  /** Mediana do preparo usada para preencher (só do treino). */
  prepMedian: number;
  /** Categorias de bairro vistas no treino, em ordem alfabética. */
  categories: string[];
}

/**
 * Prepara treino e teste. Tudo o que é "aprendido" (mediana, categorias) sai só do treino.
 * Ordem: unidades → outlier → faltantes → texto → bairro.
 */
export function prepare(opts: PrepOptions, orders: Order[] = ORDERS, trainSize = TRAIN_SIZE): Prepared {
  const fixDist = (d: number) => (opts.fixUnits && d > METERS_OVER ? d / 1000 : d);
  let train = orders.slice(0, trainSize);
  const test = orders.slice(trainSize);
  if (opts.removeOutlier) train = train.filter((r) => r.minutes <= OUTLIER_MIN);
  const known = train.flatMap((r) => (r.prep === null ? [] : [r.prep]));
  const prepMedian = median(known);
  if (opts.missing === 'drop') train = train.filter((r) => r.prep !== null);
  const name = (r: Order) => (opts.fixText ? cleanText(r.district) : r.district);
  const categories = [...new Set(train.map(name))].sort();
  const dummies = categories.slice(1);
  const columns = ['distancia_km', 'hora', 'chovendo', 'itens', 'tempo_preparo_min'];
  if (opts.district === 'codes') columns.push('bairro_codigo');
  if (opts.district === 'onehot') columns.push(...dummies.map((c) => `bairro_${c}`));
  const row = (r: Order): number[] => {
    const base = [fixDist(r.distance), r.hour, r.rain ? 1 : 0, r.items, r.prep ?? prepMedian];
    if (opts.district === 'codes') base.push(categories.indexOf(name(r)) + 1);
    if (opts.district === 'onehot') base.push(...dummies.map((c) => (name(r) === c ? 1 : 0)));
    return base;
  };
  const testKept = opts.missing === 'drop' ? test.filter((r) => r.prep !== null) : test;
  return {
    columns,
    trainX: train.map(row),
    trainY: train.map((r) => r.minutes),
    testX: testKept.map(row),
    testY: testKept.map((r) => r.minutes),
    prepMedian,
    categories,
  };
}

export interface Evaluation {
  /** Erro absoluto médio no teste, em minutos. */
  mae: number;
  /** Previsão e valor real de cada pedido de teste. */
  pred: number[];
  testY: number[];
  trainRows: number;
  columns: string[];
}

/** Treina a regressão linear com os dados preparados e mede o erro no teste. */
export function evaluate(opts: PrepOptions, orders: Order[] = ORDERS): Evaluation {
  const p = prepare(opts, orders);
  const pred = predict(fitLinear(p.trainX, p.trainY), p.testX);
  return { mae: mae(pred, p.testY), pred, testY: p.testY, trainRows: p.trainY.length, columns: p.columns };
}

export interface Scaled {
  train: number[][];
  test: number[][];
  means: number[];
  sds: number[];
}

/** Padronização (z = (x − média) / desvio), com média e desvio calculados SÓ no treino. */
export function standardize(train: number[][], test: number[][]): Scaled {
  const cols = train[0]?.length ?? 0;
  const means = Array.from({ length: cols }, (_, j) => mean(train.map((r) => r[j] ?? 0)));
  const sds = Array.from({ length: cols }, (_, j) => {
    const m = means[j] ?? 0;
    const sd = Math.sqrt(mean(train.map((r) => ((r[j] ?? 0) - m) ** 2)));
    return sd > 0 ? sd : 1;
  });
  const z = (r: number[]) => r.map((v, j) => (v - (means[j] ?? 0)) / (sds[j] ?? 1));
  return { train: train.map(z), test: test.map(z), means, sds };
}

/**
 * Gradiente descendente no EQM, começando com tudo zero. Devolve [intercepto, pesos]
 * ou null se divergir (o erro explode).
 */
export function gradientDescent(X: number[][], y: number[], lr: number, steps: number): number[] | null {
  const n = y.length;
  const cols = (X[0]?.length ?? 0) + 1;
  let beta = Array.from({ length: cols }, () => 0);
  if (n === 0) return beta;
  for (let t = 0; t < steps; t++) {
    const err = predict(beta, X).map((p, i) => p - (y[i] ?? 0));
    const g = Array.from({ length: cols }, (_, j) =>
      (2 / n) * err.reduce((s, e, i) => s + e * (j === 0 ? 1 : (X[i]?.[j - 1] ?? 0)), 0),
    );
    beta = beta.map((b, j) => b - lr * (g[j] ?? 0));
    if (!beta.every((b) => Number.isFinite(b) && Math.abs(b) < 1e9)) return null;
  }
  return beta;
}

export interface GdResult {
  /** Erro no teste depois dos passos; null se divergiu. */
  mae: number | null;
  /** Previsões no teste depois dos passos; null se divergiu. */
  pred: number[] | null;
  testY: number[];
  /** Média e desvio de cada coluna, calculados no treino (vazios sem padronizar). */
  means: number[];
  sds: number[];
  columns: string[];
  /** O mesmo modelo resolvido direto, para comparar. */
  exactMae: number;
}

/** Passo 4: o mesmo modelo treinado por gradiente descendente, com ou sem padronizar. */
export function evaluateGd(opts: PrepOptions, scale: boolean, lr: number, steps: number): GdResult {
  const p = prepare(opts);
  const s: Scaled = scale ? standardize(p.trainX, p.testX) : { train: p.trainX, test: p.testX, means: [], sds: [] };
  const beta = gradientDescent(s.train, p.trainY, lr, steps);
  const pred = beta ? predict(beta, s.test) : null;
  const exact = fitLinear(p.trainX, p.trainY);
  return {
    mae: pred ? mae(pred, p.testY) : null,
    pred,
    testY: p.testY,
    means: s.means,
    sds: s.sds,
    columns: p.columns,
    exactMae: mae(predict(exact, p.testX), p.testY),
  };
}

/** Os nomes de bairro distintos, com ou sem a limpeza do texto (para a figura do one-hot). */
export function districtNames(fixText: boolean, orders: Order[] = ORDERS): string[] {
  return [...new Set(orders.map((r) => (fixText ? cleanText(r.district) : r.district)))].sort();
}

/** Desvio padrão de cada feature numérica no treino (com a distância já em km). */
export function spreads(orders: Order[] = ORDERS, trainSize = TRAIN_SIZE): number[] {
  const p = prepare({ ...CLEAN, district: 'none' }, orders, trainSize);
  return standardize(p.trainX, p.testX).sds;
}

export const fmt = (v: number, d = 1) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
