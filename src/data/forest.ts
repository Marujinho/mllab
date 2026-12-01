/**
 * Aula 13: clientes de uma academia de ginástica (dados simulados) e quem cancela o plano no
 * mês seguinte. Aqui também mora uma árvore genérica (CART), que serve para classificação
 * (rótulos 0/1, impureza de Gini) e para regressão (números, erro quadrático); a aula 14 a
 * reaproveita. Os dados saem do mesmo gerador escrito em Python (src/lessons/py/l13.ts).
 */
import { parkMiller, round, type Rng } from './rng';

// ---------------------------------------------------------------- árvore genérica

export interface TreeLeaf {
  kind: 'leaf';
  n: number;
  /** Média dos rótulos: na classificação, a fração de 1; na regressão, o valor previsto. */
  value: number;
}

export interface TreeSplit {
  kind: 'node';
  n: number;
  value: number;
  feature: number;
  threshold: number;
  /** Quanto o corte reduziu o erro quadrático do nó (base da importância das features). */
  gain: number;
  /** feature ≤ corte */
  left: TreeNode;
  /** feature > corte */
  right: TreeNode;
}

export type TreeNode = TreeLeaf | TreeSplit;

export interface TreeOptions {
  maxDepth: number;
  /** Quantas features sortear em cada nó (Random Forest). Sem isso, todas. */
  maxFeatures?: number;
  /** O sorteio das features; obrigatório se maxFeatures for menor que o número de features. */
  rng?: Rng;
}

const EPS = 1e-9;

/** Erro quadrático em torno da média: Σy² − (Σy)²/n, nunca negativo. */
export function sse(sum: number, sumSq: number, n: number): number {
  return n === 0 ? 0 : Math.max(0, sumSq - (sum * sum) / n);
}

/**
 * Gini de rótulos 0/1 é 2p(1 − p), exatamente o dobro da variância. Por isso o mesmo corte
 * minimiza o Gini (classificação) e o erro quadrático (regressão): uma árvore só serve às duas.
 */
export function giniOf(labels: number[]): number {
  if (labels.length === 0) return 0;
  const p = labels.reduce((a, b) => a + b, 0) / labels.length;
  return 2 * p * (1 - p);
}

/** Sorteia k índices distintos de 0..m−1 (Fisher–Yates parcial), em ordem crescente. */
export function pickFeatures(m: number, k: number, rng: Rng): number[] {
  const all = Array.from({ length: m }, (_, i) => i);
  const take = Math.max(0, Math.min(k, m));
  for (let i = 0; i < take; i++) {
    const j = i + Math.floor(rng.next() * (m - i));
    const a = all[i] ?? 0;
    all[i] = all[j] ?? 0;
    all[j] = a;
  }
  return all.slice(0, take).sort((a, b) => a - b);
}

export interface BestCut {
  feature: number;
  threshold: number;
  /** Erro quadrático somado dos dois lados. */
  sse: number;
}

/**
 * O melhor corte entre as features dadas: varre cada uma ordenada, com somas acumuladas
 * (n·log n por feature). Corte no meio entre valores vizinhos distintos; empate fica com a
 * primeira feature e o menor corte. Sem corte possível, null.
 */
export function bestCut(X: number[][], y: number[], idx: number[], features: number[]): BestCut | null {
  let best: BestCut | null = null;
  const n = idx.length;
  let total = 0;
  let totalSq = 0;
  for (const i of idx) {
    const v = y[i] ?? 0;
    total += v;
    totalSq += v * v;
  }
  for (const f of features) {
    const order = [...idx].sort((a, b) => (X[a]?.[f] ?? 0) - (X[b]?.[f] ?? 0));
    let ls = 0;
    let lq = 0;
    for (let k = 0; k < n - 1; k++) {
      const i = order[k] ?? 0;
      const v = y[i] ?? 0;
      ls += v;
      lq += v * v;
      const a = X[i]?.[f] ?? 0;
      const b = X[order[k + 1] ?? 0]?.[f] ?? 0;
      if (b <= a) continue;
      const err = sse(ls, lq, k + 1) + sse(total - ls, totalSq - lq, n - k - 1);
      if (!best || err < best.sse - EPS) best = { feature: f, threshold: (a + b) / 2, sse: err };
    }
  }
  return best;
}

/** CART: divide enquanto houver mistura, corte possível e profundidade. */
export function fitTree(X: number[][], y: number[], idx: number[], opts: TreeOptions): TreeNode {
  const m = X[0]?.length ?? 0;
  const grow = (rows: number[], depth: number): TreeNode => {
    const n = rows.length;
    let sum = 0;
    let sumSq = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (const i of rows) {
      const v = y[i] ?? 0;
      sum += v;
      sumSq += v * v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const value = n === 0 ? 0 : sum / n;
    if (depth <= 0 || n < 2 || lo === hi) return { kind: 'leaf', n, value };
    const k = opts.maxFeatures ?? m;
    const feats = k < m && opts.rng ? pickFeatures(m, k, opts.rng) : Array.from({ length: m }, (_, i) => i);
    const cut = bestCut(X, y, rows, feats);
    if (!cut) return { kind: 'leaf', n, value };
    const left = rows.filter((i) => (X[i]?.[cut.feature] ?? 0) <= cut.threshold);
    const right = rows.filter((i) => (X[i]?.[cut.feature] ?? 0) > cut.threshold);
    return {
      kind: 'node',
      n,
      value,
      feature: cut.feature,
      threshold: cut.threshold,
      gain: Math.max(0, sse(sum, sumSq, n) - cut.sse),
      left: grow(left, depth - 1),
      right: grow(right, depth - 1),
    };
  };
  return grow(idx, opts.maxDepth);
}

/** O valor da folha em que x cai. */
export function predictTree(tree: TreeNode, x: number[]): number {
  let t = tree;
  while (t.kind === 'node') t = (x[t.feature] ?? 0) > t.threshold ? t.right : t.left;
  return t.value;
}

export function countLeaves(tree: TreeNode): number {
  return tree.kind === 'leaf' ? 1 : countLeaves(tree.left) + countLeaves(tree.right);
}

export function treeDepth(tree: TreeNode): number {
  return tree.kind === 'leaf' ? 0 : 1 + Math.max(treeDepth(tree.left), treeDepth(tree.right));
}

/** A árvore como texto, no formato do export_text do scikit-learn. */
export function treeText(
  tree: TreeNode,
  rule: (feature: number, threshold: number, above: boolean) => string,
  leaf: (l: TreeLeaf) => string,
  indent = 0,
): string[] {
  const pad = '│   '.repeat(indent);
  if (tree.kind === 'leaf') return [`${pad}└── ${leaf(tree)}`];
  return [
    `${pad}├── ${rule(tree.feature, tree.threshold, false)}`,
    ...treeText(tree.left, rule, leaf, indent + 1),
    `${pad}├── ${rule(tree.feature, tree.threshold, true)}`,
    ...treeText(tree.right, rule, leaf, indent + 1),
  ];
}

/** Soma o ganho de cada feature nos nós da árvore. */
function addGains(tree: TreeNode, acc: number[]): void {
  if (tree.kind === 'leaf') return;
  acc[tree.feature] = (acc[tree.feature] ?? 0) + tree.gain;
  addGains(tree.left, acc);
  addGains(tree.right, acc);
}

/**
 * Importância das features (redução média de impureza, como o feature_importances_ do
 * scikit-learn): ganho por feature em cada árvore, normalizado para somar 1, média entre as
 * árvores e normalizado de novo. Sem nenhum corte, tudo 0 (nada de divisão por zero).
 */
export function featureImportance(trees: TreeNode[], m: number): number[] {
  const out = new Array<number>(m).fill(0);
  for (const t of trees) {
    const g = new Array<number>(m).fill(0);
    addGains(t, g);
    const s = g.reduce((a, b) => a + b, 0);
    if (s > 0) g.forEach((v, i) => (out[i] = (out[i] ?? 0) + v / s));
  }
  const total = out.reduce((a, b) => a + b, 0);
  return total > 0 ? out.map((v) => v / total) : out;
}

// ---------------------------------------------------------------- floresta

/** n sorteios com reposição de 0..n−1: a "sacola" de uma árvore. */
export function bootstrap(n: number, rng: Rng): number[] {
  return Array.from({ length: n }, () => Math.floor(rng.next() * n));
}

/** Fração das linhas que ficaram fora da sacola (nunca sorteadas). Sem linhas, 0. */
export function outOfBag(sample: number[], n: number): number {
  if (n === 0) return 0;
  const seen = new Set(sample);
  return (n - seen.size) / n;
}

export interface Forest {
  trees: TreeNode[];
  /** A sacola (linhas sorteadas) de cada árvore. */
  samples: number[][];
}

export interface ForestOptions {
  /** A árvore k (contando de 1) usa o sorteio parkMiller(seed + k). */
  seed: number;
  maxFeatures: number;
  maxDepth: number;
}

/** Random Forest: cada árvore treina na sua sacola e sorteia features em cada nó. */
export function fitForest(X: number[][], y: number[], nTrees: number, opts: ForestOptions): Forest {
  const trees: TreeNode[] = [];
  const samples: number[][] = [];
  for (let k = 1; k <= nTrees; k++) {
    const rng = parkMiller(opts.seed + k);
    const sample = bootstrap(X.length, rng);
    samples.push(sample);
    trees.push(fitTree(X, y, sample, { maxDepth: opts.maxDepth, maxFeatures: opts.maxFeatures, rng }));
  }
  return { trees, samples };
}

/** Voto de uma árvore: 1 (cancela) se a folha tiver mais de metade de 1; empate dá 0. */
export const treeVote = (tree: TreeNode, x: number[]): number => (predictTree(tree, x) > 0.5 ? 1 : 0);

/** Quantas das primeiras k árvores votam 1. */
export function countVotes(trees: TreeNode[], x: number[], k = trees.length): number {
  let v = 0;
  for (const t of trees.slice(0, k)) v += treeVote(t, x);
  return v;
}

/** A maioria decide; empate dá 0, como o voto de cada árvore. */
export const majorityVote = (votes: number, k: number): number => (votes * 2 > k ? 1 : 0);

/** Acerto de um classificador numa lista. Sem linhas, NaN. */
export function accuracyOf(predict: (x: number[]) => number, X: number[][], y: number[]): number {
  if (X.length === 0) return NaN;
  let ok = 0;
  X.forEach((x, i) => {
    if (predict(x) === y[i]) ok++;
  });
  return ok / X.length;
}

/**
 * Acerto no teste da floresta com 1, 2, …, N árvores. Os votos de cada árvore são calculados
 * uma vez e acumulados, então a curva inteira custa o mesmo que a floresta cheia.
 */
export function forestCurve(trees: TreeNode[], X: number[][], y: number[]): number[] {
  const votes = new Array<number>(X.length).fill(0);
  return trees.map((t, k) => {
    let ok = 0;
    X.forEach((x, i) => {
      votes[i] = (votes[i] ?? 0) + treeVote(t, x);
      if (majorityVote(votes[i] ?? 0, k + 1) === y[i]) ok++;
    });
    return X.length === 0 ? NaN : ok / X.length;
  });
}

// ---------------------------------------------------------------- academia

export interface Member {
  /** Visitas à academia no último mês. */
  visits: number;
  /** Meses desde a matrícula. */
  months: number;
  /** Mensalidade do plano, em R$. */
  fee: number;
  /** Aulas em grupo (spinning, funcional...) no último mês. */
  classes: number;
  age: number;
  /** O rótulo: cancelou o plano no mês seguinte? 1 = sim. */
  churn: 0 | 1;
}

export type MemberFeature = Exclude<keyof Member, 'churn'>;

export interface GymFeature {
  key: MemberFeature;
  label: string;
  /** Nome da coluna no Python. */
  py: string;
  min: number;
  max: number;
  step: number;
  show: (v: number) => string;
}

const num = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });

export const GYM_FEATURES: GymFeature[] = [
  { key: 'visits', label: 'visitas no mês', py: 'visitas_mes', min: 0, max: 20, step: 1, show: (v) => num(v) },
  { key: 'months', label: 'meses de casa', py: 'meses_de_casa', min: 1, max: 36, step: 1, show: (v) => num(v) },
  { key: 'fee', label: 'mensalidade', py: 'mensalidade', min: 99, max: 199, step: 1, show: (v) => `R$ ${num(v, 0)}` },
  { key: 'classes', label: 'aulas em grupo', py: 'aulas_em_grupo', min: 0, max: 12, step: 1, show: (v) => num(v) },
  { key: 'age', label: 'idade', py: 'idade', min: 18, max: 65, step: 1, show: (v) => `${num(v)} anos` },
];

export const GYM_SEED = 13;
export const GYM_N = 200;
/** Os primeiros 150 clientes são o treino; os 50 últimos, o teste. */
export const GYM_TRAIN_SIZE = 150;
export const PLANS = [99, 129, 159, 199];

/**
 * Gera os clientes. Quem vem pouco, é novo na academia e paga caro cancela mais; quem faz
 * aula em grupo cancela menos. A chance é uma conta só com + − × (sem exp), para o Python dar
 * exatamente os mesmos números.
 */
export function generateMembers(n = GYM_N, seed = GYM_SEED): Member[] {
  const g = parkMiller(seed);
  const out: Member[] = [];
  for (let i = 0; i < n; i++) {
    const months = 1 + Math.floor(g.next() * 36);
    const visits = Math.min(20, Math.max(0, round(9 + 4.5 * g.normal())));
    const fee = PLANS[Math.floor(g.next() * 4)] ?? 99;
    const classes = g.next() < 0.45 ? 0 : 1 + Math.floor(g.next() * 12);
    const age = 18 + Math.floor(g.next() * 48);
    let risk = 1.1 - 0.09 * visits + 0.005 * (fee - 99) - 0.05 * classes;
    if (months <= 4) risk += 0.25;
    if (visits <= 4 && months <= 12) risk += 0.2;
    const p = Math.min(0.95, Math.max(0.03, risk));
    const churn = g.next() < p ? 1 : 0;
    out.push({ visits, months, fee, classes, age, churn });
  }
  return out;
}

export const MEMBERS = generateMembers();
export const GYM_TRAIN = MEMBERS.slice(0, GYM_TRAIN_SIZE);
export const GYM_TEST = MEMBERS.slice(GYM_TRAIN_SIZE);

export const toRow = (m: Omit<Member, 'churn'>): number[] => GYM_FEATURES.map((f) => m[f.key]);
export const X_TRAIN = GYM_TRAIN.map(toRow);
export const Y_TRAIN: number[] = GYM_TRAIN.map((m) => m.churn);
export const X_TEST = GYM_TEST.map(toRow);
export const Y_TEST: number[] = GYM_TEST.map((m) => m.churn);

/** Floresta da aula: como o scikit-learn, sorteia √5 ≈ 2 features por nó e cresce sem limite. */
export const FOREST_SEED = 42;
export const FOREST_MAX_FEATURES = 2;
export const FULL_DEPTH = 30;

/** Uma árvore sozinha, sem limite de profundidade, com todas as features. */
export function singleTree(rows: number[] = X_TRAIN.map((_, i) => i)): TreeNode {
  return fitTree(X_TRAIN, Y_TRAIN, rows, { maxDepth: FULL_DEPTH });
}

/** O treino sem um bloco de `size` clientes (o bloco `block`): "e se fossem outros clientes?". */
export function withoutBlock(block: number, size = 15, n = GYM_TRAIN_SIZE): number[] {
  return Array.from({ length: n }, (_, i) => i).filter((i) => Math.floor(i / size) !== block);
}

export function gymRule(feature: number, threshold: number, above: boolean): string {
  const f = GYM_FEATURES[feature];
  return f ? `${f.label} ${above ? '>' : '≤'} ${f.show(threshold)}` : '';
}
