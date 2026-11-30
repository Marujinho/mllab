/**
 * Aulas 4 e 6: dados simulados como os de um app de namoro tipo Tinder.
 * Doze perfis em São Paulo, um registro de 48 swipes e as conversas que vieram dos matches.
 * Tudo aqui é cálculo puro, sem React; o Python das aulas é gerado destes mesmos dados.
 */

export interface Profile {
  id: number;
  name: string;
  age: number;
  district: string;
  lat: number;
  lon: number;
  interests: string[];
}

/** Um evento do registro: `from` viu o perfil de `to` e curtiu (ou não) às `hour` horas. */
export interface Swipe {
  from: number;
  to: number;
  like: boolean;
  hour: number;
}

/** Uma conversa entre dois perfis; só existe depois de um match. */
export interface Conversation {
  a: number;
  b: number;
  messages: number;
}

export const PROFILES: Profile[] = [
  { id: 1, name: 'Ana', age: 27, district: 'Pinheiros', lat: -23.5667, lon: -46.6936, interests: ['música', 'corrida', 'cinema'] },
  { id: 2, name: 'Bruno', age: 29, district: 'Vila Madalena', lat: -23.5536, lon: -46.6914, interests: ['música', 'cinema', 'culinária'] },
  { id: 3, name: 'Carla', age: 24, district: 'Moema', lat: -23.601, lon: -46.665, interests: ['yoga', 'viagem', 'pets'] },
  { id: 4, name: 'Diego', age: 31, district: 'Mooca', lat: -23.56, lon: -46.599, interests: ['futebol', 'games', 'séries'] },
  { id: 5, name: 'Elisa', age: 26, district: 'Tatuapé', lat: -23.54, lon: -46.576, interests: ['games', 'séries', 'pets'] },
  { id: 6, name: 'Felipe', age: 35, district: 'Santana', lat: -23.502, lon: -46.625, interests: ['livros', 'viagem', 'culinária'] },
  { id: 7, name: 'Gabi', age: 28, district: 'Bela Vista', lat: -23.561, lon: -46.649, interests: ['música', 'balada', 'viagem'] },
  { id: 8, name: 'Henrique', age: 25, district: 'Butantã', lat: -23.571, lon: -46.708, interests: ['corrida', 'música', 'balada'] },
  { id: 9, name: 'Isabela', age: 33, district: 'Liberdade', lat: -23.558, lon: -46.635, interests: ['livros', 'culinária', 'cinema'] },
  { id: 10, name: 'João', age: 30, district: 'Lapa', lat: -23.527, lon: -46.704, interests: ['futebol', 'corrida', 'cinema'] },
  { id: 11, name: 'Larissa', age: 22, district: 'Itaquera', lat: -23.54, lon: -46.456, interests: ['balada', 'games', 'futebol'] },
  { id: 12, name: 'Marcos', age: 38, district: 'Santo Amaro', lat: -23.654, lon: -46.71, interests: ['yoga', 'pets', 'livros'] },
];

const sw = (from: number, to: number, like: boolean, hour: number): Swipe => ({ from, to, like, hour });

/** O registro de swipes, em ordem de hora, como o app grava. */
export const SWIPES: Swipe[] = [
  sw(8, 11, true, 0), sw(11, 4, true, 1), sw(11, 7, true, 1), sw(11, 5, false, 2),
  sw(11, 10, false, 3), sw(4, 11, false, 7), sw(10, 8, false, 7), sw(1, 10, false, 8),
  sw(3, 1, false, 8), sw(12, 3, false, 9), sw(2, 10, false, 9), sw(7, 9, false, 10),
  sw(8, 3, false, 10), sw(3, 7, false, 11), sw(12, 9, false, 11), sw(9, 2, false, 12),
  sw(6, 12, false, 12), sw(3, 12, true, 13), sw(11, 8, false, 13), sw(4, 6, false, 13),
  sw(9, 7, false, 14), sw(1, 7, false, 14), sw(8, 7, false, 15), sw(12, 1, false, 15),
  sw(5, 11, false, 16), sw(9, 10, false, 16), sw(10, 2, false, 17), sw(7, 4, false, 17),
  sw(2, 9, true, 18), sw(4, 9, false, 18), sw(6, 9, true, 19), sw(12, 6, false, 19),
  sw(10, 4, true, 19), sw(1, 8, true, 20), sw(9, 6, true, 20), sw(2, 3, true, 20),
  sw(1, 2, true, 21), sw(5, 4, true, 21), sw(7, 3, true, 21), sw(6, 7, true, 21),
  sw(2, 1, true, 22), sw(4, 5, true, 22), sw(10, 1, true, 22), sw(9, 4, false, 22),
  sw(5, 6, false, 22), sw(8, 1, true, 23), sw(7, 8, true, 23), sw(5, 3, true, 23),
];

export const CONVERSATIONS: Conversation[] = [
  { a: 1, b: 2, messages: 34 },
  { a: 1, b: 8, messages: 12 },
  { a: 4, b: 5, messages: 51 },
  { a: 6, b: 9, messages: 8 },
];

/** Distância em km entre dois pontos (fórmula de haversine, Terra com raio de 6371 km). */
export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const la1 = rad(a.lat);
  const la2 = rad(b.lat);
  const h = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((rad(b.lon) - rad(a.lon)) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Quantos interesses distintos os dois perfis têm em comum. */
export function commonInterests(a: string[], b: string[]): number {
  const set = new Set(b);
  return new Set(a.filter((t) => set.has(t))).size;
}

/** Uma linha da tabela de treino: “A viu B”, com features e o rótulo. */
export interface Pair {
  from: number;
  to: number;
  fromName: string;
  toName: string;
  like: boolean;
  /** O que B fez ao ver A: curtiu, não curtiu, ou null se ainda não viu. */
  likeBack: boolean | null;
  /** O rótulo: like dos dois lados. */
  match: boolean;
  ageDiff: number;
  /** Distância arredondada a 0,1 km. */
  km: number;
  common: number;
  hour: number;
  /** Vazamento: só existe depois do match. */
  messaged: boolean;
}

const pairKey = (a: number, b: number) => `${a}>${b}`;

/** Junta perfis, swipes e conversas numa linha por swipe. Swipes com perfil desconhecido ficam de fora. */
export function buildPairs(profiles: Profile[], swipes: Swipe[], conversations: Conversation[]): Pair[] {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const seen = new Map(swipes.map((s) => [pairKey(s.from, s.to), s.like]));
  const talked = new Set(conversations.flatMap((c) => [pairKey(c.a, c.b), pairKey(c.b, c.a)]));
  const out: Pair[] = [];
  for (const s of swipes) {
    const a = byId.get(s.from);
    const b = byId.get(s.to);
    if (!a || !b) continue;
    const likeBack = seen.get(pairKey(s.to, s.from)) ?? null;
    out.push({
      from: a.id,
      to: b.id,
      fromName: a.name,
      toName: b.name,
      like: s.like,
      likeBack,
      match: s.like && likeBack === true,
      ageDiff: Math.abs(a.age - b.age),
      km: Math.round(haversineKm(a, b) * 10) / 10,
      common: commonInterests(a.interests, b.interests),
      hour: s.hour,
      messaged: talked.has(pairKey(a.id, b.id)),
    });
  }
  return out;
}

export const PAIRS: Pair[] = buildPairs(PROFILES, SWIPES, CONVERSATIONS);

/** Fração de pares com match (0 para lista vazia). */
export function matchRate(pairs: Pair[]): number {
  return pairs.length === 0 ? 0 : pairs.filter((p) => p.match).length / pairs.length;
}

export type FeatureKey = 'ageDiff' | 'km' | 'common' | 'hour';

export interface FeatureDef {
  key: FeatureKey;
  label: string;
  unit: string;
  /** Limites das faixas: [lo, hi), a última pode ser Infinity. */
  edges: number[];
  /** Um rótulo por faixa. */
  bins: string[];
  max: number;
  ticks: number[];
}

export const FEATURES: FeatureDef[] = [
  { key: 'ageDiff', label: 'diferença de idade', unit: 'anos', edges: [0, 3, 6, 10, Infinity], bins: ['0–2', '3–5', '6–9', '10+'], max: 16, ticks: [0, 5, 10, 15] },
  { key: 'km', label: 'distância', unit: 'km', edges: [0, 3, 6, 10, Infinity], bins: ['< 3', '3–6', '6–10', '10+'], max: 30, ticks: [0, 10, 20, 30] },
  { key: 'common', label: 'interesses em comum', unit: '', edges: [0, 1, 2, 3, Infinity], bins: ['0', '1', '2', '3'], max: 3.5, ticks: [0, 1, 2, 3] },
  { key: 'hour', label: 'hora do swipe', unit: 'h', edges: [0, 6, 12, 18, 24], bins: ['0–5h', '6–11h', '12–17h', '18–23h'], max: 24, ticks: [0, 6, 12, 18, 24] },
];

export interface Bin {
  lo: number;
  hi: number;
  n: number;
  matches: number;
  /** Taxa de match na faixa (0 se a faixa está vazia). */
  rate: number;
}

/** Taxa de match por faixa de uma feature. Faixa = [lo, hi); valores fora de todas as faixas ficam de fora. */
export function binRates(pairs: Pair[], key: FeatureKey, edges: number[]): Bin[] {
  const bins: Bin[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const lo = edges[i] ?? 0;
    const hi = edges[i + 1] ?? 0;
    const inBin = pairs.filter((p) => p[key] >= lo && p[key] < hi);
    const matches = inBin.filter((p) => p.match).length;
    bins.push({ lo, hi, n: inBin.length, matches, rate: inBin.length ? matches / inBin.length : 0 });
  }
  return bins;
}

/** Fração de pares em que a regra acerta o rótulo (0 para lista vazia). */
export function ruleAccuracy(pairs: Pair[], predict: (p: Pair) => boolean): number {
  return pairs.length === 0 ? 0 : pairs.filter((p) => predict(p) === p.match).length / pairs.length;
}

/** A regra honesta do passo 4: só usa o que existe na hora do swipe. */
export const honestRule = (p: Pair) => p.common >= 2 && p.km <= 6.5;
/** A regra com vazamento: olha uma coluna que só nasce depois do match. */
export const leakyRule = (p: Pair) => p.messaged;

/** Viés de amostra: só os pares que o app mostrou, até `maxKm`. */
export function withinKm(pairs: Pair[], maxKm: number): Pair[] {
  return pairs.filter((p) => p.km <= maxKm);
}

/* ---------- Aula 6: regressão logística na distância ---------- */

export const KM = PAIRS.map((p) => p.km);
export const MATCH: number[] = PAIRS.map((p) => (p.match ? 1 : 0));

/** σ(z) = 1 / (1 + e^−z), sem estourar para z muito negativo. */
export function sigmoid(z: number): number {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const e = Math.exp(z);
  return e / (1 + e);
}

export function predictProba(w: number, b: number, xs: number[]): number[] {
  return xs.map((x) => sigmoid(w * x + b));
}

const EPS = 1e-15;

/** Log-loss médio: −média( y·log p + (1 − y)·log(1 − p) ), com p limitado a [1e−15, 1 − 1e−15]. 0 para lista vazia. */
export function logLoss(ys: number[], ps: number[]): number {
  if (ys.length === 0) return 0;
  let s = 0;
  ys.forEach((y, i) => {
    const p = Math.min(1 - EPS, Math.max(EPS, ps[i] ?? 0.5));
    s += y * Math.log(p) + (1 - y) * Math.log(1 - p);
  });
  return -s / ys.length;
}

/** Erro quadrático médio entre rótulo (0/1) e probabilidade. 0 para lista vazia. */
export function mseProb(ys: number[], ps: number[]): number {
  if (ys.length === 0) return 0;
  return ys.reduce((s, y, i) => s + ((ps[i] ?? 0) - y) ** 2, 0) / ys.length;
}

/** Gradiente do log-loss médio em (w, b). */
export function logLossGrad(w: number, b: number, xs: number[], ys: number[]): { gw: number; gb: number } {
  if (xs.length === 0) return { gw: 0, gb: 0 };
  let gw = 0;
  let gb = 0;
  xs.forEach((x, i) => {
    const e = sigmoid(w * x + b) - (ys[i] ?? 0);
    gw += e * x;
    gb += e;
  });
  return { gw: gw / xs.length, gb: gb / xs.length };
}

/**
 * Melhor w e b por gradiente descendente. Treina com x padronizado (média 0, desvio 1),
 * que converge rápido, e devolve os pesos na escala original (km).
 */
export function fitLogistic(xs: number[], ys: number[], iters = 4000, lr = 0.5): { w: number; b: number } {
  if (xs.length === 0) return { w: 0, b: 0 };
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length) || 1;
  const zs = xs.map((x) => (x - m) / sd);
  let w = 0;
  let b = 0;
  for (let t = 0; t < iters; t++) {
    const g = logLossGrad(w, b, zs, ys);
    w -= lr * g.gw;
    b -= lr * g.gb;
  }
  return { w: w / sd, b: b - (w * m) / sd };
}

export interface Confusion {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  correct: number;
}

/** Classifica como match quando p ≥ limiar e conta acertos e erros. */
export function confusion(ys: number[], ps: number[], threshold: number): Confusion {
  const c: Confusion = { tp: 0, fp: 0, tn: 0, fn: 0, correct: 0 };
  ys.forEach((y, i) => {
    const yes = (ps[i] ?? 0) >= threshold;
    if (yes && y === 1) c.tp++;
    else if (yes) c.fp++;
    else if (y === 1) c.fn++;
    else c.tn++;
  });
  c.correct = c.tp + c.tn;
  return c;
}

/** Distância em que p = limiar, para desenhar a fronteira: x = (logit(t) − b) / w. Null se não existe. */
export function boundaryX(w: number, b: number, threshold: number): number | null {
  if (w === 0 || threshold <= 0 || threshold >= 1) return null;
  return (Math.log(threshold / (1 - threshold)) - b) / w;
}
