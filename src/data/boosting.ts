/**
 * Aula 14: aluguel de apartamentos (dados simulados) e Gradient Boosting feito à mão:
 * começa pela média, e cada rodada treina uma árvore rasa nos resíduos e soma um pedaço dela.
 * A árvore é a mesma da aula 13 (src/data/forest.ts). Os dados saem do mesmo gerador escrito em
 * Python (src/lessons/py/l14.ts).
 */
import { fitTree, predictTree, type TreeNode } from './forest';
import { parkMiller, round } from './rng';

export interface Flat {
  /** Área em m². */
  area: number;
  rooms: number;
  /** Distância até a estação de metrô mais próxima, em metros. */
  metro: number;
  floor: number;
  /** O alvo: aluguel mensal em R$. */
  rent: number;
}

export type FlatFeature = Exclude<keyof Flat, 'rent'>;

export interface FlatFeatureInfo {
  key: FlatFeature;
  label: string;
  /** Nome da coluna no Python. */
  py: string;
  min: number;
  max: number;
  step: number;
  show: (v: number) => string;
}

const num = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
export const brl = (v: number) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
/** Com sinal: "+R$ 420", "−R$ 610". */
export const signedBrl = (v: number) => `${v < 0 ? '−' : '+'}R$ ${Math.abs(Math.round(v)).toLocaleString('pt-BR')}`;

export const FLAT_FEATURES: FlatFeatureInfo[] = [
  { key: 'area', label: 'área', py: 'area_m2', min: 25, max: 120, step: 1, show: (v) => `${num(v)} m²` },
  { key: 'rooms', label: 'quartos', py: 'quartos', min: 1, max: 3, step: 1, show: (v) => num(v) },
  { key: 'metro', label: 'metrô', py: 'dist_metro_m', min: 100, max: 3000, step: 50, show: (v) => `${num(v, 0)} m` },
  { key: 'floor', label: 'andar', py: 'andar', min: 0, max: 20, step: 1, show: (v) => num(v) },
];

export const FLAT_SEED = 14;
export const FLAT_N = 200;
/** Os primeiros 150 apartamentos são o treino; os 50 últimos, o teste. */
export const FLAT_TRAIN_SIZE = 150;

/**
 * Gera os apartamentos. O aluguel sobe com a área, os quartos e o andar, e dá um salto perto
 * do metrô (degraus que uma reta não pega e uma árvore pega). Só + − × e arredondamento, para o
 * Python dar exatamente os mesmos números.
 */
export function generateFlats(n = FLAT_N, seed = FLAT_SEED): Flat[] {
  const g = parkMiller(seed);
  const out: Flat[] = [];
  for (let i = 0; i < n; i++) {
    const area = 25 + Math.floor(g.next() * 96);
    const rooms = area < 45 ? 1 : area < 75 ? 2 : 3;
    const metro = 100 + 50 * Math.floor(g.next() * 59);
    const floor = Math.floor(g.next() * 21);
    const near = metro <= 500 ? 700 : metro <= 1200 ? 300 : 0;
    const raw = 500 + 30 * area + 200 * (rooms - 1) + near + 15 * floor + 300 * g.normal();
    const rent = 10 * round(raw / 10);
    out.push({ area, rooms, metro, floor, rent });
  }
  return out;
}

export const FLATS = generateFlats();
export const FLAT_TRAIN = FLATS.slice(0, FLAT_TRAIN_SIZE);
export const FLAT_TEST = FLATS.slice(FLAT_TRAIN_SIZE);

export const flatRow = (f: Omit<Flat, 'rent'>): number[] => FLAT_FEATURES.map((x) => f[x.key]);
export const XF_TRAIN = FLAT_TRAIN.map(flatRow);
export const YF_TRAIN = FLAT_TRAIN.map((f) => f.rent);
export const XF_TEST = FLAT_TEST.map(flatRow);
export const YF_TEST = FLAT_TEST.map((f) => f.rent);

export const mean = (v: number[]) => (v.length === 0 ? 0 : v.reduce((a, b) => a + b, 0) / v.length);

/** Raiz do erro quadrático médio, em R$: o "erro típico". Listas vazias dão NaN. */
export function rmse(y: number[], pred: number[]): number {
  const n = Math.min(y.length, pred.length);
  if (n === 0) return NaN;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const d = (y[i] ?? 0) - (pred[i] ?? 0);
    s += d * d;
  }
  return Math.sqrt(s / n);
}

/** Resíduo = real − previsto: quanto falta (ou sobra) em cada apartamento. */
export function residuals(y: number[], pred: number[]): number[] {
  return y.map((v, i) => v - (pred[i] ?? 0));
}

export interface Boosted {
  /** O ponto de partida: a média do treino. */
  base: number;
  lr: number;
  /** A árvore de cada rodada, treinada nos resíduos daquele momento. */
  trees: TreeNode[];
  /** RMSE de treino depois de 0, 1, …, rounds rodadas. */
  train: number[];
  /** RMSE de teste depois de 0, 1, …, rounds rodadas. */
  test: number[];
}

/**
 * Gradient Boosting (erro quadrático): previsão = média; a cada rodada, uma árvore de
 * profundidade `depth` aprende os resíduos e a previsão anda `lr` × o que ela diz.
 */
export function boost(
  X: number[][],
  y: number[],
  rounds: number,
  lr: number,
  depth: number,
  Xt: number[][] = [],
  yt: number[] = [],
): Boosted {
  const base = mean(y);
  const pred = y.map(() => base);
  const predT = yt.map(() => base);
  const all = X.map((_, i) => i);
  const trees: TreeNode[] = [];
  const train = [rmse(y, pred)];
  const test = [rmse(yt, predT)];
  for (let r = 0; r < rounds; r++) {
    const tree = fitTree(X, residuals(y, pred), all, { maxDepth: depth });
    trees.push(tree);
    X.forEach((x, i) => (pred[i] = (pred[i] ?? 0) + lr * predictTree(tree, x)));
    Xt.forEach((x, i) => (predT[i] = (predT[i] ?? 0) + lr * predictTree(tree, x)));
    train.push(rmse(y, pred));
    test.push(rmse(yt, predT));
  }
  return { base, lr, trees, train, test };
}

/** A previsão depois das primeiras `rounds` rodadas (todas, sem o argumento). */
export function boostPredict(model: Boosted, x: number[], rounds = model.trees.length): number {
  let p = model.base;
  for (const t of model.trees.slice(0, rounds)) p += model.lr * predictTree(t, x);
  return p;
}

/** A rodada de menor erro no teste (a primeira, em empate). */
export function bestRound(test: number[]): number {
  return test.reduce((k, v, i) => (v < (test[k] ?? Infinity) ? i : k), 0);
}

export const LEARNING_RATES = [0.05, 0.1, 0.3, 1];
export const MAX_ROUNDS = 200;
export const BOOST_DEPTH = 2;

export function flatRule(feature: number, threshold: number, above: boolean): string {
  const f = FLAT_FEATURES[feature];
  return f ? `${f.label} ${above ? '>' : '≤'} ${f.show(threshold)}` : '';
}
