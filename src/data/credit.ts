/**
 * Aula 7: clientes de um banco digital (dados simulados, como os de um banco tipo Nubank)
 * e uma árvore de decisão mínima (CART: Gini, cortes binários em features numéricas).
 */
export interface Customer {
  /** Renda mensal em R$. */
  income: number;
  /** Quanto da renda já vai para dívidas, em %. */
  debt: number;
  /** Atrasos de pagamento nos últimos 12 meses. */
  late: number;
  age: number;
  /** O rótulo: pagou a fatura em dia? */
  paid: boolean;
}

export type Feature = 'income' | 'debt' | 'late' | 'age';

export interface FeatureInfo {
  key: Feature;
  label: string;
  /** Nome da coluna no Python. */
  py: string;
  min: number;
  max: number;
  step: number;
  show: (v: number) => string;
}

const c = (income: number, debt: number, late: number, age: number, paid: 0 | 1): Customer => ({
  income,
  debt,
  late,
  age,
  paid: paid === 1,
});

export const CUSTOMERS: Customer[] = [
  c(1800, 24, 0, 25, 1),
  c(13100, 60, 0, 63, 1),
  c(1600, 41, 0, 29, 0),
  c(3900, 12, 0, 42, 1),
  c(3400, 28, 1, 24, 1),
  c(2400, 12, 0, 63, 1),
  c(2200, 12, 2, 53, 0),
  c(5200, 27, 1, 62, 1),
  c(12200, 24, 0, 21, 1),
  c(10800, 45, 1, 36, 0),
  c(4000, 14, 0, 32, 1),
  c(2500, 56, 0, 60, 1),
  c(5400, 63, 2, 27, 0),
  c(7600, 57, 1, 55, 0),
  c(8100, 19, 0, 36, 1),
  c(4700, 31, 1, 30, 1),
  c(7600, 13, 1, 54, 1),
  c(3900, 31, 0, 53, 1),
  c(10000, 6, 0, 23, 0),
  c(5000, 6, 2, 30, 0),
  c(4000, 19, 1, 43, 1),
  c(3500, 14, 1, 38, 1),
  c(2400, 29, 1, 36, 0),
  c(4800, 19, 3, 48, 0),
  c(10700, 63, 2, 53, 1),
  c(5600, 51, 0, 40, 0),
  c(5200, 7, 1, 23, 1),
  c(7900, 67, 0, 42, 0),
  c(7000, 47, 1, 59, 0),
  c(4500, 18, 4, 47, 0),
  c(3000, 69, 2, 35, 0),
  c(8900, 40, 0, 34, 1),
  c(3900, 48, 0, 33, 0),
  c(10000, 7, 0, 63, 1),
  c(6000, 11, 4, 33, 0),
  c(3100, 26, 0, 30, 1),
];

/** Os primeiros 26 clientes são o treino; os 10 últimos, o teste. */
export const TRAIN_SIZE = 26;
export const TRAIN = CUSTOMERS.slice(0, TRAIN_SIZE);
export const TEST = CUSTOMERS.slice(TRAIN_SIZE);

export const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
const num = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });

export const FEATURES: FeatureInfo[] = [
  { key: 'income', label: 'renda', py: 'renda_mensal', min: 1000, max: 15000, step: 100, show: brl },
  { key: 'debt', label: 'comprometimento', py: 'comprometimento', min: 0, max: 80, step: 1, show: (v) => `${num(v)}%` },
  { key: 'late', label: 'atrasos', py: 'atrasos', min: 0, max: 6, step: 1, show: (v) => num(v) },
  { key: 'age', label: 'idade', py: 'idade', min: 18, max: 70, step: 1, show: (v) => `${num(v)} anos` },
];

export function featureInfo(f: Feature): FeatureInfo {
  return FEATURES.find((x) => x.key === f) ?? (FEATURES[0] as FeatureInfo);
}

/** Impureza de Gini: 1 − p(sim)² − p(não)². 0 = todos iguais; 0,5 = meio a meio. */
export function gini(labels: boolean[]): number {
  if (labels.length === 0) return 0;
  const p = labels.filter(Boolean).length / labels.length;
  return 1 - p * p - (1 - p) * (1 - p);
}

export interface Side {
  n: number;
  /** Quantos pagaram em dia. */
  yes: number;
  gini: number;
}

export interface SplitScore {
  feature: Feature;
  threshold: number;
  /** feature ≤ corte */
  left: Side;
  /** feature > corte */
  right: Side;
  /** Gini de cada lado, ponderado pelo tamanho. */
  weighted: number;
  /** Acertos se cada lado responder a sua maioria. */
  correct: number;
}

const side = (rows: Customer[]): Side => {
  const labels = rows.map((r) => r.paid);
  return { n: rows.length, yes: labels.filter(Boolean).length, gini: gini(labels) };
};

/** A maioria decide; empate nega (como o scikit-learn, que escolhe a primeira classe: 0 = não). */
export const majority = (yes: number, n: number) => yes * 2 > n;

const hits = (s: Side) => (majority(s.yes, s.n) ? s.yes : s.n - s.yes);

export function scoreSplit(rows: Customer[], feature: Feature, threshold: number): SplitScore {
  const left = side(rows.filter((r) => r[feature] <= threshold));
  const right = side(rows.filter((r) => r[feature] > threshold));
  const n = rows.length;
  const weighted = n === 0 ? 0 : (left.n * left.gini + right.n * right.gini) / n;
  return { feature, threshold, left, right, weighted, correct: hits(left) + hits(right) };
}

/** Cortes possíveis: o meio entre cada par de valores vizinhos distintos (como o scikit-learn). */
export function candidateCuts(values: number[]): number[] {
  const u = [...new Set(values)].sort((a, b) => a - b);
  return u.slice(1).map((v, i) => ((u[i] ?? v) + v) / 2);
}

/** Testa todo corte de toda feature e fica com o menor Gini ponderado (empate: o primeiro). */
export function bestSplit(rows: Customer[], features: Feature[] = FEATURES.map((f) => f.key)): SplitScore | null {
  let best: SplitScore | null = null;
  for (const f of features) {
    for (const t of candidateCuts(rows.map((r) => r[f]))) {
      const s = scoreSplit(rows, f, t);
      if (!best || s.weighted < best.weighted - 1e-12) best = s;
    }
  }
  return best;
}

export interface Leaf {
  kind: 'leaf';
  n: number;
  yes: number;
}

export interface Node {
  kind: 'node';
  n: number;
  yes: number;
  feature: Feature;
  threshold: number;
  /** feature ≤ corte */
  left: Tree;
  /** feature > corte */
  right: Tree;
}

export type Tree = Leaf | Node;

/** CART: divide enquanto o nó tiver mistura, houver corte e a profundidade deixar. */
export function buildTree(rows: Customer[], maxDepth: number): Tree {
  const n = rows.length;
  const yes = rows.filter((r) => r.paid).length;
  if (maxDepth <= 0 || yes === 0 || yes === n) return { kind: 'leaf', n, yes };
  const s = bestSplit(rows);
  if (!s) return { kind: 'leaf', n, yes };
  return {
    kind: 'node',
    n,
    yes,
    feature: s.feature,
    threshold: s.threshold,
    left: buildTree(rows.filter((r) => r[s.feature] <= s.threshold), maxDepth - 1),
    right: buildTree(rows.filter((r) => r[s.feature] > s.threshold), maxDepth - 1),
  };
}

export interface PathStep {
  feature: Feature;
  threshold: number;
  /** true quando o valor ficou acima do corte. */
  above: boolean;
  value: number;
}

/** O caminho de um cliente da raiz até a folha, e a decisão. */
export function explain(tree: Tree, who: Omit<Customer, 'paid'>): { steps: PathStep[]; leaf: Leaf; approve: boolean } {
  const steps: PathStep[] = [];
  let t = tree;
  while (t.kind === 'node') {
    const value = who[t.feature];
    const above = value > t.threshold;
    steps.push({ feature: t.feature, threshold: t.threshold, above, value });
    t = above ? t.right : t.left;
  }
  return { steps, leaf: t, approve: majority(t.yes, t.n) };
}

export const predict = (tree: Tree, who: Omit<Customer, 'paid'>) => explain(tree, who).approve;

export function accuracy(tree: Tree, rows: Customer[]): number {
  if (rows.length === 0) return NaN;
  return rows.filter((r) => predict(tree, r) === r.paid).length / rows.length;
}

export function depth(tree: Tree): number {
  return tree.kind === 'leaf' ? 0 : 1 + Math.max(depth(tree.left), depth(tree.right));
}

export function leaves(tree: Tree): number {
  return tree.kind === 'leaf' ? 1 : leaves(tree.left) + leaves(tree.right);
}

export interface DepthPoint {
  depth: number;
  train: number;
  test: number;
}

/** Acerto em treino e teste para cada profundidade máxima de 0 a max. */
export function depthCurve(max: number, train = TRAIN, test = TEST): DepthPoint[] {
  return Array.from({ length: max + 1 }, (_, d) => {
    const t = buildTree(train, d);
    return { depth: d, train: accuracy(t, train), test: accuracy(t, test) };
  });
}

/** A regra de um nó em palavras: "atrasos > 1,5". */
export function rule(feature: Feature, threshold: number, above: boolean): string {
  const f = featureInfo(feature);
  return `${f.label} ${above ? '>' : '≤'} ${f.show(threshold)}`;
}

/** A árvore como texto, no formato do export_text do scikit-learn, com nomes em português. */
export function treeLines(tree: Tree, indent = 0): string[] {
  const pad = '│   '.repeat(indent);
  if (tree.kind === 'leaf') {
    const ok = majority(tree.yes, tree.n);
    return [`${pad}└── ${ok ? 'aprova' : 'nega'} (${tree.yes} de ${tree.n} pagaram)`];
  }
  return [
    `${pad}├── ${rule(tree.feature, tree.threshold, false)}`,
    ...treeLines(tree.left, indent + 1),
    `${pad}├── ${rule(tree.feature, tree.threshold, true)}`,
    ...treeLines(tree.right, indent + 1),
  ];
}
