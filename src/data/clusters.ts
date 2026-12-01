/**
 * Aula 18: clientes de uma loja online (dados simulados) e o K-means. Cada cliente tem só duas
 * colunas: pedidos por ano e ticket médio em R$. Não há rótulo: ninguém disse quais são os grupos.
 * O Python da aula (src/lessons/py/l18.ts) recebe estes mesmos números como literais.
 */
import { parkMiller, round } from './rng';

export interface Shopper {
  /** Pedidos nos últimos 12 meses. */
  orders: number;
  /** Ticket médio em R$. */
  ticket: number;
}

/** Um ponto em qualquer número de dimensões. */
export type Point = number[];

export const SHOP_SEED = 1818;

/**
 * Como os dados foram simulados: quatro perfis de 15 clientes. O modelo nunca vê esta lista;
 * ela só existe para gerar a base (e para os testes conferirem que o K-means reencontra os perfis).
 */
const PROFILES = [
  { orders: 3, sdOrders: 1.2, ticket: 110, sdTicket: 25 },
  { orders: 22, sdOrders: 3, ticket: 85, sdTicket: 18 },
  { orders: 4, sdOrders: 1.5, ticket: 520, sdTicket: 60 },
  { orders: 18, sdOrders: 3, ticket: 410, sdTicket: 55 },
];
const PER_PROFILE = 15;

/** Gera os clientes perfil a perfil e embaralha (Fisher–Yates com o mesmo sorteio). */
export function generateShoppers(seed = SHOP_SEED): { rows: Shopper[]; profile: number[] } {
  const g = parkMiller(seed);
  const rows: Shopper[] = [];
  const profile: number[] = [];
  PROFILES.forEach((p, k) => {
    for (let i = 0; i < PER_PROFILE; i++) {
      rows.push({
        orders: Math.max(1, round(p.orders + p.sdOrders * g.normal())),
        ticket: Math.max(30, round(p.ticket + p.sdTicket * g.normal())),
      });
      profile.push(k);
    }
  });
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(g.next() * (i + 1));
    [rows[i], rows[j]] = [rows[j] as Shopper, rows[i] as Shopper];
    [profile[i], profile[j]] = [profile[j] as number, profile[i] as number];
  }
  return { rows, profile };
}

const GENERATED = generateShoppers();
export const SHOPPERS: Shopper[] = GENERATED.rows;
/** O perfil de origem de cada cliente: só para os testes, nunca para o modelo. */
export const SOURCE_PROFILE: number[] = GENERATED.profile;
export const SHOP_X: Point[] = SHOPPERS.map((s) => [s.orders, s.ticket]);

export const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;

/* ---------- escala ---------- */

export interface Scaler {
  mean: number[];
  /** Desvio padrão populacional (como o StandardScaler); coluna constante usa 1, para não dividir por 0. */
  scale: number[];
}

export function fitScaler(X: Point[]): Scaler {
  const d = X[0]?.length ?? 0;
  const n = X.length;
  const mean = Array.from({ length: d }, (_, j) => (n === 0 ? 0 : X.reduce((s, r) => s + (r[j] ?? 0), 0) / n));
  const scale = mean.map((m, j) => {
    const v = n === 0 ? 0 : X.reduce((s, r) => s + ((r[j] ?? 0) - m) ** 2, 0) / n;
    const sd = Math.sqrt(v);
    return sd > 1e-12 ? sd : 1;
  });
  return { mean, scale };
}

export const transform = (sc: Scaler, X: Point[]): Point[] =>
  X.map((r) => r.map((v, j) => (v - (sc.mean[j] ?? 0)) / (sc.scale[j] ?? 1)));

export const inverse = (sc: Scaler, X: Point[]): Point[] =>
  X.map((r) => r.map((v, j) => v * (sc.scale[j] ?? 1) + (sc.mean[j] ?? 0)));

/* ---------- K-means ---------- */

export const dist2 = (a: Point, b: Point) => a.reduce((s, v, j) => s + (v - (b[j] ?? 0)) ** 2, 0);

/** Cada ponto vai para o centro mais perto (empate: o de menor índice). */
export function assign(X: Point[], centers: Point[]): number[] {
  return X.map((x) => {
    let best = 0;
    let bd = Infinity;
    centers.forEach((c, k) => {
      const d = dist2(x, c);
      if (d < bd) {
        bd = d;
        best = k;
      }
    });
    return best;
  });
}

/** Cada centro vai para a média dos seus pontos. Grupo vazio: o centro fica onde está (nada de NaN). */
export function moveCenters(X: Point[], labels: number[], centers: Point[]): Point[] {
  return centers.map((c, k) => {
    const mine = X.filter((_, i) => labels[i] === k);
    if (mine.length === 0) return [...c];
    return c.map((_, j) => mine.reduce((s, r) => s + (r[j] ?? 0), 0) / mine.length);
  });
}

/** Inércia: soma das distâncias ao quadrado de cada ponto até o centro do seu grupo. */
export function inertia(X: Point[], centers: Point[], labels: number[]): number {
  return X.reduce((s, x, i) => {
    const c = centers[labels[i] ?? 0];
    return s + (c ? dist2(x, c) : 0);
  }, 0);
}

export interface KState {
  centers: Point[];
  /** null antes da primeira atribuição. */
  labels: number[] | null;
  /** O que o próximo clique faz. */
  next: 'assign' | 'move';
  /** Quantos meio-passos (atribuir ou mover) já foram dados. */
  moves: number;
  /** true quando atribuir não mudou ninguém de grupo. */
  done: boolean;
}

export const startState = (centers: Point[]): KState => ({
  centers: centers.map((c) => [...c]),
  labels: null,
  next: 'assign',
  moves: 0,
  done: false,
});

/** Um clique do laboratório: alterna entre atribuir e mover. */
export function kStep(X: Point[], st: KState): KState {
  if (st.done) return st;
  if (st.next === 'assign') {
    const labels = assign(X, st.centers);
    const same = st.labels !== null && labels.every((l, i) => l === st.labels?.[i]);
    return { centers: st.centers, labels, next: 'move', moves: st.moves + 1, done: same };
  }
  const labels = st.labels ?? assign(X, st.centers);
  return { centers: moveCenters(X, labels, st.centers), labels, next: 'assign', moves: st.moves + 1, done: false };
}

/** Inércia do estado; antes de atribuir, conta cada ponto no centro mais perto. */
export const stateInertia = (X: Point[], st: KState) => inertia(X, st.centers, st.labels ?? assign(X, st.centers));

/** Os índices de k clientes distintos, sorteados com a semente (os centros do começo). */
export function pickIndices(n: number, k: number, seed: number): number[] {
  const g = parkMiller(seed);
  const idx: number[] = [];
  const kk = Math.max(0, Math.min(k, n));
  while (idx.length < kk) {
    const i = Math.floor(g.next() * n);
    if (!idx.includes(i)) idx.push(i);
  }
  return idx;
}

/** As sementes dos começos do laboratório (a primeira também no Python); a 4 cai num mínimo pior. */
export const START_SEEDS = [23, 4, 21, 9];

/** k pontos distintos da base como centros iniciais, sorteados com a semente. */
export const pickCenters = (X: Point[], k: number, seed: number): Point[] =>
  pickIndices(X.length, k, seed).map((i) => [...(X[i] ?? [])]);

export interface KResult {
  centers: Point[];
  labels: number[];
  inertia: number;
  /** Rodadas de atribuir + mover até ninguém trocar de grupo. */
  iterations: number;
}

/** Lloyd: atribui e move até ninguém trocar de grupo (ou maxIter). */
export function kmeans(X: Point[], init: Point[], maxIter = 100): KResult {
  let centers = init.map((c) => [...c]);
  let labels = assign(X, centers);
  let it = 0;
  while (it < maxIter) {
    it++;
    centers = moveCenters(X, labels, centers);
    const next = assign(X, centers);
    const same = next.every((l, i) => l === labels[i]);
    labels = next;
    if (same) break;
  }
  return { centers, labels, inertia: inertia(X, centers, labels), iterations: it };
}

/**
 * k-means++ (o começo padrão do scikit-learn): o primeiro centro é um ponto sorteado; cada
 * próximo é sorteado com chance proporcional à distância² até o centro mais perto já escolhido.
 */
export function plusPlus(X: Point[], k: number, seed: number): Point[] {
  const g = parkMiller(seed);
  if (X.length === 0 || k <= 0) return [];
  const centers: Point[] = [[...(X[Math.floor(g.next() * X.length)] ?? [])]];
  while (centers.length < Math.min(k, X.length)) {
    const d = X.map((x) => Math.min(...centers.map((c) => dist2(x, c))));
    const total = d.reduce((s, v) => s + v, 0);
    if (total <= 0) break;
    let r = g.next() * total;
    let i = 0;
    while (i < d.length - 1 && r >= (d[i] ?? 0)) r -= d[i++] ?? 0;
    centers.push([...(X[i] ?? [])]);
  }
  return centers;
}

/** Como o n_init do scikit-learn: roda com vários começos k-means++ e fica com a menor inércia. */
export function bestOf(X: Point[], k: number, tries = 50, seed = 1): KResult {
  let best: KResult | null = null;
  for (let t = 0; t < tries; t++) {
    const r = kmeans(X, plusPlus(X, k, seed + t));
    if (!best || r.inertia < best.inertia - 1e-9) best = r;
  }
  return best ?? { centers: [], labels: X.map(() => 0), inertia: 0, iterations: 0 };
}

/** A inércia da melhor solução para k = 1, 2, …, kMax. */
export function elbowCurve(X: Point[], kMax: number): number[] {
  return Array.from({ length: kMax }, (_, i) => bestOf(X, i + 1).inertia);
}

/**
 * O cotovelo: o primeiro k em que um grupo a mais baixa a inércia em menos de `frac` da inércia
 * com um grupo só. Dali em diante, cada grupo novo quase não ajuda.
 */
export function elbowK(curve: number[], frac = 0.1): number {
  const base = curve[0] ?? 0;
  for (let i = 0; i + 1 < curve.length; i++) {
    if ((curve[i] ?? 0) - (curve[i + 1] ?? 0) < frac * base) return i + 1;
  }
  return curve.length;
}

/* ---------- dar nome aos grupos ---------- */

export interface Segment {
  name: string;
  campaign: string;
}

/** Nome e campanha a partir do centro (em pedidos e R$), comparado com a média da loja. */
export function nameSegment(center: Point, avg: Point): Segment {
  const many = (center[0] ?? 0) >= (avg[0] ?? 0);
  const big = (center[1] ?? 0) >= (avg[1] ?? 0);
  if (many && big) return { name: 'VIP', campaign: 'acesso antecipado e frete grátis' };
  if (many) return { name: 'Fiéis do dia a dia', campaign: 'combo “leve 3” para subir o ticket' };
  if (big) return { name: 'Compra grande, rara', campaign: 'lembrete de datas e lançamentos' };
  return { name: 'Ocasionais', campaign: 'cupom de volta para reativar' };
}

export interface GroupSummary {
  n: number;
  /** Média de pedidos por ano e de ticket do grupo, nas unidades originais. */
  center: Point;
  segment: Segment;
}

/** Resume cada grupo nas unidades originais (pedidos, R$), na ordem dos rótulos. */
export function summarize(X: Point[], labels: number[], k: number): GroupSummary[] {
  const avg = moveCenters(X, X.map(() => 0), [[0, 0]])[0] ?? [0, 0];
  const out: GroupSummary[] = [];
  for (let g = 0; g < k; g++) {
    const mine = X.filter((_, i) => labels[i] === g);
    const center = mine.length === 0 ? [0, 0] : moveCenters(mine, mine.map(() => 0), [[0, 0]])[0] ?? [0, 0];
    out.push({ n: mine.length, center, segment: nameSegment(center, avg) });
  }
  return out;
}
