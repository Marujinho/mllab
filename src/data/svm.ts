/**
 * Aula 16: avaliações de restaurante num app de entrega (dados simulados, como os de um app
 * tipo iFood). Cada avaliação tem os minutos de atraso, a nota do entregador e se foi positiva.
 * O SVM é treinado com SMO (Platt), o mesmo tipo de algoritmo do libsvm que o SVC do
 * scikit-learn usa: determinístico, sem sorteio.
 */
export interface Review {
  /** Minutos de atraso em relação ao horário prometido; nos pedidos agendados, negativo = chegou antes. */
  delay: number;
  /** Nota do entregador no app, de 1 a 5. */
  rating: number;
  /** O rótulo: a avaliação do restaurante foi positiva? */
  positive: boolean;
}

const r = (delay: number, rating: number, positive: 0 | 1): Review => ({ delay, rating, positive: positive === 1 });

/** 30 avaliações que uma reta separa sem erro. */
export const REVIEWS: Review[] = [
  r(25, 4.6, 1), r(34, 3.6, 0), r(9, 4.7, 1), r(37, 4.6, 0), r(0, 4.6, 1), r(19, 3.6, 0),
  r(4, 3.6, 1), r(29, 3.9, 0), r(10, 4.0, 1), r(25, 3.4, 0), r(23, 5.0, 1), r(34, 4.2, 0),
  r(22, 4.6, 1), r(33, 4.3, 0), r(28, 5.0, 1), r(37, 4.0, 0), r(1, 3.9, 1), r(20, 3.0, 0),
  r(3, 4.4, 1), r(29, 3.0, 0), r(15, 4.7, 1), r(27, 3.5, 0), r(6, 4.8, 1), r(30, 4.1, 0),
  r(7, 4.7, 1), r(20, 3.7, 0), r(20, 4.3, 1), r(26, 3.1, 0), r(29, 4.7, 1), r(24, 3.8, 0),
];

/** Uma avaliação "fora da curva": 25 min de atraso, mas o cliente achou que valeu a espera. */
export const OUTLIER: Review = r(25, 4.0, 1);

/** Pedidos agendados: chegar cedo demais também irrita (ninguém em casa, comida esfriando). */
export const SCHEDULED: Review[] = [
  r(-7, 4.6, 1), r(8, 3.3, 0), r(-3, 5.0, 1), r(28, 3.9, 0), r(-4, 4.2, 1), r(-17, 3.5, 0),
  r(-1, 4.3, 1), r(-23, 3.2, 0), r(8, 4.4, 1), r(28, 4.3, 0), r(-3, 4.9, 1), r(-13, 3.6, 0),
  r(2, 4.3, 1), r(23, 3.3, 0), r(-4, 4.3, 1), r(22, 4.8, 0), r(14, 4.8, 1), r(28, 3.3, 0),
  r(5, 4.5, 1), r(6, 3.4, 0), r(-2, 4.7, 1), r(17, 4.1, 0), r(13, 4.2, 1), r(26, 3.4, 0),
  r(-6, 4.4, 1), r(24, 4.1, 0), r(-6, 4.5, 1), r(-22, 3.8, 0), r(-8, 4.5, 1), r(-4, 3.5, 0),
  r(-3, 4.9, 1), r(-23, 3.9, 0), r(-6, 4.1, 1), r(17, 3.6, 0), r(-6, 4.9, 1), r(-22, 3.7, 0),
];

/** C grande o bastante para não tolerar nenhum erro: a margem "dura". */
export const HARD_C = 1000;

export type Vec = number[];
export type Kernel = (a: Vec, b: Vec) => number;

export const linearKernel: Kernel = (a, b) => a.reduce((s, v, i) => s + v * (b[i] ?? 0), 0);

/** RBF: 1 para avaliações iguais, perto de 0 para avaliações distantes. */
export const rbfKernel =
  (gamma: number): Kernel =>
  (a, b) =>
    Math.exp(-gamma * a.reduce((s, v, i) => s + (v - (b[i] ?? 0)) ** 2, 0));

export interface Scaler {
  mean: Vec;
  std: Vec;
}

/** Média e desvio-padrão de cada coluna (como o StandardScaler). Coluna constante: desvio 1, sem dividir por zero. */
export function fitScaler(X: Vec[]): Scaler {
  const d = X[0]?.length ?? 0;
  const n = X.length;
  const mean = Array.from({ length: d }, (_, j) => (n ? X.reduce((s, x) => s + (x[j] ?? 0), 0) / n : 0));
  const std = mean.map((m, j) => {
    const v = n ? X.reduce((s, x) => s + ((x[j] ?? 0) - m) ** 2, 0) / n : 0;
    return v > 1e-24 ? Math.sqrt(v) : 1;
  });
  return { mean, std };
}

export const scale = (s: Scaler, x: Vec): Vec => x.map((v, j) => (v - (s.mean[j] ?? 0)) / (s.std[j] ?? 1));

export const toXY = (rows: Review[]) => ({
  X: rows.map((p) => [p.delay, p.rating]),
  y: rows.map((p) => (p.positive ? 1 : -1)),
});

export interface Svm {
  /** Pontos de treino já padronizados. */
  X: Vec[];
  y: number[];
  alpha: number[];
  b: number;
  C: number;
  kernel: Kernel;
  scaler: Scaler;
  /** Só para o kernel linear: f(z) = w·z + b no espaço padronizado. */
  w: Vec | null;
}

/**
 * Treina um SVM com SMO, como o libsvm: a cada passo escolhe o par de pontos que mais viola as
 * condições do ótimo (KKT), otimiza os dois multiplicadores α juntos e repete até a violação
 * ficar menor que `tol`. Os pontos com α > 0 são os vetores de suporte.
 */
export function trainSvm(rows: Review[], C: number, kernel: Kernel = linearKernel, fixedScaler?: Scaler): Svm {
  const linear = kernel === linearKernel;
  const tol = 1e-6;
  const maxIter = 100_000;
  const raw = toXY(rows);
  // Um scaler fixo deixa comparar modelos treinados com e sem um ponto, na mesma régua.
  const scaler = fixedScaler ?? fitScaler(raw.X);
  const X = raw.X.map((x) => scale(scaler, x));
  const y = raw.y;
  const n = X.length;
  const yy = (i: number) => y[i] ?? 0;
  // Q[i][j] = yi·yj·K(xi, xj); G = Qα − 1 é o gradiente do problema dual.
  const Q = X.map((a, i) => X.map((b, j) => yy(i) * yy(j) * kernel(a, b)));
  const q = (i: number, j: number) => Q[i]?.[j] ?? 0;
  const alpha = new Array<number>(n).fill(0);
  const G = new Array<number>(n).fill(-1);
  const a = (i: number) => alpha[i] ?? 0;
  const up = (t: number) => (yy(t) > 0 ? a(t) < C : a(t) > 0);
  const low = (t: number) => (yy(t) > 0 ? a(t) > 0 : a(t) < C);

  for (let iter = 0; iter < maxIter; iter++) {
    let i = -1;
    let j = -1;
    let gmax = -Infinity;
    let gmin = Infinity;
    for (let t = 0; t < n; t++) {
      const v = -yy(t) * (G[t] ?? 0);
      if (up(t) && v > gmax) {
        gmax = v;
        i = t;
      }
      if (low(t) && v < gmin) {
        gmin = v;
        j = t;
      }
    }
    if (i < 0 || j < 0 || gmax - gmin < tol) break;
    const ai = a(i);
    const aj = a(j);
    const Gi = G[i] ?? 0;
    const Gj = G[j] ?? 0;
    let ni: number;
    let nj: number;
    if (yy(i) !== yy(j)) {
      const quad = Math.max(1e-12, q(i, i) + q(j, j) + 2 * q(i, j));
      const delta = (-Gi - Gj) / quad;
      const diff = ai - aj;
      ni = ai + delta;
      nj = aj + delta;
      if (diff > 0) {
        if (nj < 0) [nj, ni] = [0, diff];
      } else if (ni < 0) [ni, nj] = [0, -diff];
      if (diff > 0) {
        if (ni > C) [ni, nj] = [C, C - diff];
      } else if (nj > C) [nj, ni] = [C, C + diff];
    } else {
      const quad = Math.max(1e-12, q(i, i) + q(j, j) - 2 * q(i, j));
      const delta = (Gi - Gj) / quad;
      const sum = ai + aj;
      ni = ai - delta;
      nj = aj + delta;
      if (sum > C) {
        if (ni > C) [ni, nj] = [C, sum - C];
      } else if (nj < 0) [nj, ni] = [0, sum];
      if (sum > C) {
        if (nj > C) [nj, ni] = [C, sum - C];
      } else if (ni < 0) [ni, nj] = [0, sum];
    }
    const di = ni - ai;
    const dj = nj - aj;
    alpha[i] = ni;
    alpha[j] = nj;
    for (let t = 0; t < n; t++) G[t] = (G[t] ?? 0) + q(t, i) * di + q(t, j) * dj;
  }

  // b: média dos pontos livres (0 < α < C), que ficam exatamente na margem; sem nenhum, o meio do intervalo possível.
  let sum = 0;
  let free = 0;
  let lo = -Infinity;
  let hi = Infinity;
  for (let t = 0; t < n; t++) {
    const bt = -yy(t) * (G[t] ?? 0); // = yt − Σ αk·yk·K(xk, xt)
    const at = a(t);
    if (at > 1e-12 && at < C - 1e-12) {
      sum += bt;
      free++;
    } else if ((yy(t) > 0) === (at <= 1e-12)) lo = Math.max(lo, bt);
    else hi = Math.min(hi, bt);
  }
  const b = free > 0 ? sum / free : Number.isFinite(lo) && Number.isFinite(hi) ? (lo + hi) / 2 : Number.isFinite(lo) ? lo : Number.isFinite(hi) ? hi : 0;

  const w = linear
    ? Array.from({ length: X[0]?.length ?? 0 }, (_, d) =>
        X.reduce((s, x, k) => s + (alpha[k] ?? 0) * (y[k] ?? 0) * (x[d] ?? 0), 0),
      )
    : null;
  return { X, y, alpha, b, C, kernel, scaler, w };
}

/** f(x) para uma avaliação em unidades reais (minutos, nota). Positivo = avaliação positiva. */
export function decision(m: Svm, x: Vec): number {
  const z = scale(m.scaler, x);
  if (m.w) return linearKernel(m.w, z) + m.b;
  let s = m.b;
  m.X.forEach((xk, k) => {
    const a = m.alpha[k] ?? 0;
    if (a > 0) s += a * (m.y[k] ?? 0) * m.kernel(xk, z);
  });
  return s;
}

/** Índices dos vetores de suporte (α > 0). */
export function supportIdx(m: Svm, eps = 1e-6): number[] {
  return m.alpha.flatMap((a, i) => (a > eps * m.C ? [i] : []));
}

export function accuracy(m: Svm, rows: Review[]): number {
  if (rows.length === 0) return 0;
  return rows.filter((p) => decision(m, [p.delay, p.rating]) > 0 === p.positive).length / rows.length;
}

/** Largura da faixa (2/‖w‖) no espaço padronizado; null sem reta definida (w = 0). */
export function marginWidth(m: Svm): number | null {
  const norm = m.w ? Math.hypot(...m.w) : 0;
  return norm > 1e-12 ? 2 / norm : null;
}

/** A mesma faixa, medida em minutos de atraso com a nota fixa. null se a faixa é horizontal. */
export function marginMinutes(m: Svm): number | null {
  const w0 = m.w?.[0] ?? 0;
  return Math.abs(w0) > 1e-12 ? (2 / Math.abs(w0)) * (m.scaler.std[0] ?? 1) : null;
}

/** Uma reta a·x + c·y = d em unidades reais. */
export interface Line {
  a: number;
  c: number;
  d: number;
}

/** A reta f(x) = k de um SVM linear, já em minutos e nota. */
export function levelLine(m: Svm, k: number): Line | null {
  if (!m.w) return null;
  const [w0 = 0, w1 = 0] = m.w;
  const [s0 = 1, s1 = 1] = m.scaler.std;
  const [m0 = 0, m1 = 0] = m.scaler.mean;
  // w0·(x − m0)/s0 + w1·(y − m1)/s1 + b = k
  const a = w0 / s0;
  const c = w1 / s1;
  if (Math.abs(a) + Math.abs(c) < 1e-12) return null;
  return { a, c, d: k - m.b + a * m0 + c * m1 };
}

/** A reta escrita como nota = inclinação · atraso + altura (como nos controles do lab). null se vertical. */
export function slopeForm(l: Line): { slope: number; height: number } | null {
  return Math.abs(l.c) > 1e-12 ? { slope: -l.a / l.c, height: l.d / l.c } : null;
}

export type Segment = [number, number, number, number];

/** Recorta a reta no retângulo do gráfico. null se ela não passa por ele. */
export function clipLine(l: Line, xd: [number, number], yd: [number, number]): Segment | null {
  const pts: [number, number][] = [];
  const add = (x: number, y: number) => {
    const ex = (xd[1] - xd[0]) * 1e-9;
    const ey = (yd[1] - yd[0]) * 1e-9;
    if (x >= xd[0] - ex && x <= xd[1] + ex && y >= yd[0] - ey && y <= yd[1] + ey && Number.isFinite(x) && Number.isFinite(y)) {
      if (!pts.some(([px, py]) => Math.abs(px - x) <= ex * 10 && Math.abs(py - y) <= ey * 10)) pts.push([x, y]);
    }
  };
  if (Math.abs(l.c) > 1e-12) for (const x of xd) add(x, (l.d - l.a * x) / l.c);
  if (Math.abs(l.a) > 1e-12) for (const y of yd) add((l.d - l.c * y) / l.a, y);
  const [p, q] = pts;
  return p && q ? [p[0], p[1], q[0], q[1]] : null;
}

/**
 * Uma reta que a pessoa desenha no lab: nota = inclinação · atraso + altura. Positiva acima dela.
 * Devolve a folga com sinal: a distância (padronizada) até a avaliação mais perto do lado certo;
 * negativa se alguma avaliação ficou do lado errado. Também conta os erros.
 */
export function manualLine(rows: Review[], slope: number, height: number) {
  const { X } = toXY(rows);
  const s = fitScaler(X);
  // y − slope·x − height = 0, nas coordenadas padronizadas: w = (−slope·s0, s1)
  const w0 = -slope * (s.std[0] ?? 1);
  const w1 = s.std[1] ?? 1;
  const norm = Math.hypot(w0, w1);
  const dist = rows.map((p) => {
    const raw = p.rating - slope * p.delay - height;
    return ((p.positive ? 1 : -1) * raw) / norm;
  });
  const slack = dist.length ? Math.min(...dist) : 0;
  const nearest = dist.indexOf(slack);
  const errors = dist.filter((v) => v < 0).length;
  // norm: quanto a nota sobe para andar 1 de distância padronizada; serve para desenhar a faixa.
  return { slack, nearest, errors, norm, line: { a: -slope, c: 1, d: height } as Line, dist };
}

/** A mesma folga para um SVM linear (sinal: lado certo positivo). */
export function svmSlack(m: Svm): number {
  const norm = m.w ? Math.hypot(...m.w) : 0;
  if (norm < 1e-12 || m.y.length === 0) return 0;
  return Math.min(...m.X.map((z, i) => ((m.y[i] ?? 0) * (linearKernel(m.w ?? [], z) + m.b)) / norm));
}

/**
 * Fronteira f = 0 de qualquer modelo, por marching squares numa grade nx × ny:
 * devolve segmentos em unidades reais, prontos para desenhar.
 */
export function contour(f: (x: number, y: number) => number, xd: [number, number], yd: [number, number], nx = 48, ny = 32): Segment[] {
  const gx = (i: number) => xd[0] + ((xd[1] - xd[0]) * i) / nx;
  const gy = (j: number) => yd[0] + ((yd[1] - yd[0]) * j) / ny;
  const v: number[][] = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: ny + 1 }, (_, j) => f(gx(i), gy(j))));
  const at = (i: number, j: number) => {
    const z = v[i]?.[j] ?? 0;
    return Number.isFinite(z) ? z : 0;
  };
  const cross = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): [number, number] => {
    const t = z1 === z2 ? 0.5 : z1 / (z1 - z2);
    return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  };
  const segs: Segment[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const corners: [number, number, number][] = [
        [gx(i), gy(j), at(i, j)],
        [gx(i + 1), gy(j), at(i + 1, j)],
        [gx(i + 1), gy(j + 1), at(i + 1, j + 1)],
        [gx(i), gy(j + 1), at(i, j + 1)],
      ];
      const hits: [number, number][] = [];
      for (let e = 0; e < 4; e++) {
        const p = corners[e];
        const q = corners[(e + 1) % 4];
        if (p && q && p[2] > 0 !== q[2] > 0) hits.push(cross(p[0], p[1], p[2], q[0], q[1], q[2]));
      }
      // 2 cortes: um segmento; 4 (sela): dois, ligando vizinhos.
      for (let h = 0; h + 1 < hits.length; h += 2) {
        const p = hits[h];
        const q = hits[h + 1];
        if (p && q) segs.push([p[0], p[1], q[0], q[1]]);
      }
    }
  }
  return segs;
}

/** Os valores de C do controle deslizante, de margem bem flexível a dura. */
export const C_STEPS = [0.03, 0.1, 0.3, 1, 3, 10, 100, HARD_C];

/** Gammas do kernel RBF no lab: suave, bom, decorado. */
export const GAMMAS = [0.3, 1, 30];
/** C usado com o kernel. */
export const KERNEL_C = 10;

const num = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
export const fmtC = (c: number) => num(c, 2);
export const fmtMin = (v: number) => `${num(v)} min`;
export const fmtRating = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
