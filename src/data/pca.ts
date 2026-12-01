/**
 * Aula 19: músicas de um app de streaming (dados simulados) com 8 características cada, e o PCA
 * para resumir as 8 colunas em 2. O mesmo gerador está em Python (src/lessons/py/l19.ts), montado
 * a partir das constantes daqui, com as contas na mesma ordem: mesmas músicas no lab e no Python.
 */
import { fitScaler, transform, type Point } from './clusters';
import { parkMiller, round } from './rng';

export interface SongCol {
  /** Nome da coluna no Python. */
  key: string;
  label: string;
  /** Casas decimais do valor. */
  digits: number;
  lo: number;
  hi: number;
  show: (v: number) => string;
}

const dec = (v: number, d: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

export const SONG_COLS: SongCol[] = [
  { key: 'dancante', label: 'dançante', digits: 2, lo: 0, hi: 1, show: (v) => dec(v, 2) },
  { key: 'energia', label: 'energia', digits: 2, lo: 0, hi: 1, show: (v) => dec(v, 2) },
  { key: 'acustica', label: 'acústica', digits: 2, lo: 0, hi: 1, show: (v) => dec(v, 2) },
  { key: 'fala', label: 'fala', digits: 2, lo: 0, hi: 1, show: (v) => dec(v, 2) },
  { key: 'duracao_min', label: 'duração', digits: 1, lo: 1, hi: 12, show: (v) => `${dec(v, 1)} min` },
  { key: 'bpm', label: 'BPM', digits: 0, lo: 50, hi: 200, show: (v) => dec(v, 0) },
  { key: 'volume_db', label: 'volume', digits: 1, lo: -30, hi: 0, show: (v) => `${dec(v, 1)} dB` },
  { key: 'popularidade', label: 'popularidade', digits: 0, lo: 0, hi: 100, show: (v) => dec(v, 0) },
];

export interface Style {
  name: string;
  /** Média e desvio de cada coluna, na ordem de SONG_COLS. */
  mean: number[];
  sd: number[];
}

export const STYLES: Style[] = [
  { name: 'funk', mean: [0.86, 0.78, 0.1, 0.18, 2.6, 130, -4.5, 72], sd: [0.05, 0.07, 0.06, 0.05, 0.3, 5, 1.2, 14] },
  { name: 'MPB acústica', mean: [0.52, 0.32, 0.82, 0.05, 4.1, 96, -11.5, 55], sd: [0.08, 0.08, 0.08, 0.02, 0.5, 10, 1.8, 16] },
  { name: 'eletrônica', mean: [0.7, 0.9, 0.04, 0.06, 5.8, 126, -4, 60], sd: [0.06, 0.05, 0.03, 0.02, 0.7, 3, 1, 15] },
  { name: 'rap', mean: [0.74, 0.66, 0.16, 0.38, 3.3, 88, -6.5, 66], sd: [0.06, 0.08, 0.08, 0.07, 0.4, 8, 1.3, 14] },
];

export const SONG_SEED = 1919;
export const PER_STYLE = 12;

export interface Song {
  values: number[];
  /** Índice em STYLES. O PCA não vê esta coluna: ela só pinta o gráfico. */
  style: number;
}

/** Gera as músicas estilo a estilo, coluna a coluna: média + desvio · normal, arredonda e limita. */
export function generateSongs(perStyle = PER_STYLE, seed = SONG_SEED): Song[] {
  const g = parkMiller(seed);
  const out: Song[] = [];
  STYLES.forEach((st, s) => {
    for (let i = 0; i < perStyle; i++) {
      const values = SONG_COLS.map((c, j) => {
        const v = round((st.mean[j] ?? 0) + (st.sd[j] ?? 0) * g.normal(), c.digits);
        return Math.min(c.hi, Math.max(c.lo, v));
      });
      out.push({ values, style: s });
    }
  });
  return out;
}

export const SONGS = generateSongs();
export const SONG_X: Point[] = SONGS.map((s) => s.values);

/* ---------- álgebra ---------- */

/** Matriz de covariância (n − 1 no denominador, como o PCA do scikit-learn). */
export function covariance(X: Point[]): number[][] {
  const n = X.length;
  const d = X[0]?.length ?? 0;
  const mean = Array.from({ length: d }, (_, j) => (n === 0 ? 0 : X.reduce((s, r) => s + (r[j] ?? 0), 0) / n));
  const S = Array.from({ length: d }, () => Array.from({ length: d }, () => 0));
  if (n < 2) return S;
  for (let a = 0; a < d; a++) {
    for (let b = a; b < d; b++) {
      let s = 0;
      for (const r of X) s += ((r[a] ?? 0) - (mean[a] ?? 0)) * ((r[b] ?? 0) - (mean[b] ?? 0));
      const v = s / (n - 1);
      (S[a] as number[])[b] = v;
      (S[b] as number[])[a] = v;
    }
  }
  return S;
}

/**
 * Autovalores e autovetores de uma matriz simétrica pelo método de Jacobi: gira pares de eixos
 * até zerar tudo fora da diagonal. Devolve do maior autovalor para o menor; cada vetor tem
 * comprimento 1 e a entrada de maior módulo positiva (o sinal de um autovetor é arbitrário).
 */
export function symEigen(M: number[][], maxSweeps = 100): { values: number[]; vectors: number[][] } {
  const n = M.length;
  const A = M.map((r) => [...r]);
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  const at = (X: number[][], i: number, j: number) => X[i]?.[j] ?? 0;
  const set = (X: number[][], i: number, j: number, v: number) => {
    (X[i] as number[])[j] = v;
  };
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let off = 0;
    let diag = 0;
    for (let i = 0; i < n; i++) {
      diag += at(A, i, i) ** 2;
      for (let j = i + 1; j < n; j++) off += at(A, i, j) ** 2;
    }
    if (off <= 1e-30 * Math.max(diag, 1e-300)) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = at(A, p, q);
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (at(A, q, q) - at(A, p, p)) / (2 * apq);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = at(A, k, p);
          const akq = at(A, k, q);
          set(A, k, p, c * akp - s * akq);
          set(A, k, q, s * akp + c * akq);
        }
        for (let k = 0; k < n; k++) {
          const apk = at(A, p, k);
          const aqk = at(A, q, k);
          set(A, p, k, c * apk - s * aqk);
          set(A, q, k, s * apk + c * aqk);
        }
        for (let k = 0; k < n; k++) {
          const vkp = at(V, k, p);
          const vkq = at(V, k, q);
          set(V, k, p, c * vkp - s * vkq);
          set(V, k, q, s * vkp + c * vkq);
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => at(A, b, b) - at(A, a, a));
  const values = order.map((i) => Math.max(0, at(A, i, i)));
  const vectors = order.map((i) => {
    const v = Array.from({ length: n }, (_, k) => at(V, k, i));
    const big = v.reduce((m, x, k) => (Math.abs(x) > Math.abs(v[m] ?? 0) ? k : m), 0);
    return (v[big] ?? 0) < 0 ? v.map((x) => -x) : v;
  });
  return { values, vectors };
}

/* ---------- PCA ---------- */

export interface PcaFit {
  mean: number[];
  /** Desvio usado para padronizar cada coluna (1 quando não padroniza ou a coluna é constante). */
  scale: number[];
  /** As componentes principais: uma direção (de comprimento 1) por linha, da que mais espalha para a que menos. */
  components: number[][];
  /** Variância dos dados ao longo de cada componente. */
  variance: number[];
  /** Fração da variância total em cada componente: decrescente, soma 1 (ou tudo 0 se não houver variância). */
  ratio: number[];
}

/** PCA: (padroniza), centraliza e acha as direções de maior espalhamento da covariância. */
export function fitPca(X: Point[], standardize = true): PcaFit {
  const sc = fitScaler(X);
  const scale = standardize ? sc.scale : sc.mean.map(() => 1);
  const Z = transform({ mean: sc.mean, scale }, X);
  const { values, vectors } = symEigen(covariance(Z));
  const total = values.reduce((s, v) => s + v, 0);
  return {
    mean: sc.mean,
    scale,
    components: vectors,
    variance: values,
    ratio: values.map((v) => (total > 0 ? v / total : 0)),
  };
}

/** As coordenadas de cada linha nas k primeiras componentes. */
export function project(fit: PcaFit, X: Point[], k = 2): Point[] {
  const Z = transform({ mean: fit.mean, scale: fit.scale }, X);
  const comps = fit.components.slice(0, k);
  return Z.map((z) => comps.map((c) => c.reduce((s, w, j) => s + w * (z[j] ?? 0), 0)));
}

/** A soma acumulada da variância explicada: quanto as k primeiras guardam juntas. */
export function cumulative(ratio: number[]): number[] {
  let s = 0;
  return ratio.map((r) => (s += r));
}

/** Quantas componentes guardam pelo menos `target` da variância. */
export function componentsFor(ratio: number[], target: number): number {
  const c = cumulative(ratio);
  const i = c.findIndex((v) => v >= target - 1e-12);
  return i === -1 ? ratio.length : i + 1;
}

/** Variância dos pontos 2D projetados numa direção de ângulo `deg` graus (uᵀ S u). */
export function varianceAlong(S: number[][], deg: number): number {
  const a = (deg * Math.PI) / 180;
  const u = [Math.cos(a), Math.sin(a)];
  let v = 0;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) v += (u[i] ?? 0) * (S[i]?.[j] ?? 0) * (u[j] ?? 0);
  return v;
}

/** O ângulo (0° a 180°) de uma direção 2D. */
export function angleOf(v: number[]): number {
  const deg = (Math.atan2(v[1] ?? 0, v[0] ?? 0) * 180) / Math.PI;
  return ((deg % 180) + 180) % 180;
}

/** As colunas que mais pesam numa componente, da maior para a menor (em módulo). */
export function topLoadings(component: number[], n = 3): { col: number; weight: number }[] {
  return component
    .map((weight, col) => ({ col, weight }))
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
    .slice(0, n);
}

/**
 * Pureza: para cada grupo, quantas músicas são do estilo mais comum nele, somado e dividido pelo total.
 * 1 = cada grupo é um estilo só.
 */
export function purity(labels: number[], truth: number[], k: number): number {
  if (labels.length === 0) return 0;
  let hit = 0;
  for (let g = 0; g < k; g++) {
    const counts = new Map<number, number>();
    labels.forEach((l, i) => {
      if (l === g) counts.set(truth[i] ?? -1, (counts.get(truth[i] ?? -1) ?? 0) + 1);
    });
    hit += Math.max(0, ...counts.values());
  }
  return hit / labels.length;
}
