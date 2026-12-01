/**
 * Aula 15: k vizinhos mais próximos (KNN) no app de namoro da aula 4.
 * Cada swipe vira um ponto com duas colunas da tabela de pares: distância em km e interesses
 * em comum. Para prever um swipe novo, olhamos os k swipes antigos mais parecidos e eles votam.
 * A base maior é sorteada com o mesmo gerador do Python (Park–Miller): números idênticos.
 */
import { parkMiller, round } from './rng';

export interface Sample {
  /** Distância entre os dois perfis, em km (três casas: metros). */
  km: number;
  /** Interesses em comum, de 0 a 3. */
  common: number;
  /** O rótulo: deu match? */
  match: boolean;
}

export const KNN_SEED = 1068;
export const KNN_TRAIN = 120;
export const KNN_TEST = 60;

/** Chance de match: sobe com os interesses em comum, cai com a distância (o padrão da aula 4). */
export function matchChance(km: number, common: number): number {
  return Math.min(0.95, Math.max(0.03, 0.12 + 0.26 * common - 0.015 * km));
}

/** Swipes simulados; o mesmo laço em Python (src/lessons/py/l15.ts) dá exatamente os mesmos. */
export function generateSamples(n = KNN_TRAIN + KNN_TEST, seed = KNN_SEED): Sample[] {
  const g = parkMiller(seed);
  const out: Sample[] = [];
  for (let i = 0; i < n; i++) {
    const u = g.next();
    const km = round(0.5 + 24.5 * u * u, 3);
    const common = Math.floor(g.next() * 4);
    const match = g.next() < matchChance(km, common);
    out.push({ km, common, match });
  }
  return out;
}

export const SAMPLES = generateSamples();
export const TRAIN = SAMPLES.slice(0, KNN_TRAIN);
export const TEST = SAMPLES.slice(KNN_TRAIN);

/** As colunas que entram na distância, na ordem: [km, interesses]. */
export const COLUMNS = ['km', 'interesses'] as const;
export const toVec = (s: { km: number; common: number }): number[] => [s.km, s.common];

/** O quadrado da diferença em cada coluna: o quanto cada uma pesa na distância. */
export function squaredDiffs(a: number[], b: number[]): number[] {
  return a.map((v, i) => (v - (b[i] ?? 0)) ** 2);
}

/** Distância euclidiana: √(soma dos quadrados das diferenças). */
export function distance(a: number[], b: number[]): number {
  return Math.sqrt(squaredDiffs(a, b).reduce((s, v) => s + v, 0));
}

export interface Scaler {
  mean: number[];
  sd: number[];
}

/** Média e desvio (populacional, como o StandardScaler) de cada coluna. Coluna constante: desvio 1, nada de divisão por zero. */
export function fitScaler(rows: number[][]): Scaler {
  const d = rows[0]?.length ?? 0;
  const n = rows.length;
  const mean = Array.from({ length: d }, (_, j) => (n ? rows.reduce((s, r) => s + (r[j] ?? 0), 0) / n : 0));
  const sd = mean.map((m, j) => {
    const v = n ? rows.reduce((s, r) => s + ((r[j] ?? 0) - m) ** 2, 0) / n : 0;
    return v > 0 ? Math.sqrt(v) : 1;
  });
  return { mean, sd };
}

/** z = (x − média) / desvio, coluna a coluna. */
export function transform(sc: Scaler, x: number[]): number[] {
  return x.map((v, j) => (v - (sc.mean[j] ?? 0)) / (sc.sd[j] ?? 1));
}

export interface Neighbor {
  /** Posição na lista de treino. */
  index: number;
  distance: number;
}

/**
 * Os k pontos mais próximos de x. Empate na distância: vem antes quem aparece antes no treino.
 * k é limitado a [0, n].
 */
export function neighbors(train: number[][], x: number[], k: number): Neighbor[] {
  const kk = Math.max(0, Math.min(Math.floor(k), train.length));
  return train
    .map((r, index) => ({ index, distance: distance(r, x) }))
    .sort((a, b) => a.distance - b.distance || a.index - b.index)
    .slice(0, kk);
}

export interface Vote {
  yes: number;
  n: number;
  /** Maioria diz match. Empate (ou nenhum voto): sem match, como o scikit-learn, que fica com a menor classe (0). */
  match: boolean;
}

export function vote(labels: boolean[]): Vote {
  const yes = labels.filter(Boolean).length;
  return { yes, n: labels.length, match: yes * 2 > labels.length };
}

export interface Model {
  scaled: boolean;
  scaler: Scaler;
  /** O treino já no espaço em que a distância é medida. */
  X: number[][];
  y: boolean[];
}

/** "Treinar" um KNN é só guardar o treino (e, com escala, a média e o desvio dele). */
export function fit(train: Sample[], scaled: boolean): Model {
  const raw = train.map(toVec);
  const scaler = scaled ? fitScaler(raw) : { mean: raw[0]?.map(() => 0) ?? [], sd: raw[0]?.map(() => 1) ?? [] };
  return { scaled, scaler, X: raw.map((r) => transform(scaler, r)), y: train.map((s) => s.match) };
}

export interface Prediction extends Vote {
  near: Neighbor[];
}

export function predict(m: Model, who: { km: number; common: number }, k: number): Prediction {
  const near = neighbors(m.X, transform(m.scaler, toVec(who)), k);
  return { near, ...vote(near.map((nb) => m.y[nb.index] ?? false)) };
}

/** Fração de acertos (NaN para lista vazia). */
export function accuracy(m: Model, rows: Sample[], k: number): number {
  if (rows.length === 0) return NaN;
  return rows.filter((r) => predict(m, r, k).match === r.match).length / rows.length;
}

export interface KPoint {
  k: number;
  train: number;
  test: number;
}

/** Acerto no treino e no teste para cada k. */
const defaultCurves = new Map<boolean, KPoint[]>();

export function kCurve(ks: number[], scaled = true, train = TRAIN, test = TEST): KPoint[] {
  // A curva padrão (K_VALUES nos swipes da aula) é pedida pela aula e pelo Python: calcula uma vez.
  const isDefault = ks === K_VALUES && train === TRAIN && test === TEST;
  const cached = isDefault ? defaultCurves.get(scaled) : undefined;
  if (cached) return cached;
  const curve = computeCurve(ks, scaled, train, test);
  if (isDefault) defaultCurves.set(scaled, curve);
  return curve;
}

function computeCurve(ks: number[], scaled: boolean, train: Sample[], test: Sample[]): KPoint[] {
  const m = fit(train, scaled);
  // Ordena os vizinhos de cada linha uma vez só (até o maior k) e corta para cada k: mesmo
  // resultado que predict(m, r, k), sem refazer a ordenação a cada k.
  const maxK = Math.max(0, ...ks);
  const ranked = (rows: Sample[]) =>
    rows.map((r) => ({
      match: r.match,
      labels: neighbors(m.X, transform(m.scaler, toVec(r)), maxK).map((nb) => m.y[nb.index] ?? false),
    }));
  const acc = (rows: { match: boolean; labels: boolean[] }[], k: number) => {
    if (rows.length === 0) return NaN;
    const kk = Math.max(0, Math.floor(k));
    return rows.filter((r) => vote(r.labels.slice(0, kk)).match === r.match).length / rows.length;
  };
  const tr = ranked(train);
  const te = ranked(test);
  return ks.map((k) => ({ k, train: acc(tr, k), test: acc(te, k) }));
}

/** Os valores de k do passo 3: ímpares (nada de empate no voto), de 1 até o treino inteiro. */
export const K_VALUES = [1, 3, 5, 7, 9, 11, 15, 21, 31, 45, 61, 91, 119];

/** O k de melhor acerto no teste; empate fica com o menor k (o modelo mais simples de calcular). 0 sem pontos. */
export function bestK(curve: KPoint[]): number {
  let best: KPoint | undefined;
  for (const p of curve) if (!best || p.test > best.test) best = p;
  return best?.k ?? 0;
}

/**
 * Quanto cada coluna pesa, em média, na distância entre os pontos: a soma dos quadrados das
 * diferenças por coluna, sobre todos os pares, dividida pelo total. As frações somam 1
 * (todas 0 se os pontos são idênticos).
 */
export function columnShare(rows: number[][]): number[] {
  const d = rows[0]?.length ?? 0;
  const tot = new Array<number>(d).fill(0);
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      squaredDiffs(rows[i] ?? [], rows[j] ?? []).forEach((v, c) => {
        tot[c] = (tot[c] ?? 0) + v;
      });
    }
  }
  const sum = tot.reduce((s, v) => s + v, 0);
  return tot.map((v) => (sum > 0 ? v / sum : 0));
}
