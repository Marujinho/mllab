import { describe, expect, it } from 'vitest';
import { PY_SONGS_GEN } from '../lessons/py/l19';
import { bestOf } from './clusters';
import {
  PER_STYLE,
  SONGS,
  SONG_COLS,
  SONG_SEED,
  SONG_X,
  STYLES,
  angleOf,
  componentsFor,
  covariance,
  cumulative,
  fitPca,
  generateSongs,
  project,
  purity,
  symEigen,
  topLoadings,
  varianceAlong,
} from './pca';

const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * (b[i] ?? 0), 0);

/** O que o PCA do scikit-learn 1.9 dá nas músicas da aula (rodado com o passo 3 do Python). */
const SKL_RATIO = [
  0.49092237358703583, 0.24050526801091363, 0.15960575863472826, 0.05428806737300029, 0.022418375416370904,
  0.013172293756398761, 0.011590448367696954, 0.007497414853855384,
];
const SKL_VAR = [
  4.010940243774931, 1.9649792109827835, 1.3040130067177798, 0.44354506109004493, 0.18316289701886013,
  0.10762044260547073, 0.0946964292169283, 0.06125547455064824,
];
const SKL_PC1 = [
  -0.4399520359620587, -0.4553683664635493, 0.4652214154226008, -0.11830695215948718, 0.08455829540747235,
  -0.3194108062013437, -0.4535645083847417, -0.23186251286782097,
];
const SKL_PC2 = [
  0.253726158645709, -0.17591671178455184, -0.021549658247926012, 0.6264042902957783, -0.5748099253600992,
  -0.4158793397086307, -0.08600539283952574, 0.03272034803899358,
];
/** As duas primeiras coordenadas da primeira música (transform do scikit-learn). */
const SKL_FIRST = [-1.7890151965312382, 0.3169643099539354];
const SKL_RAW_RATIO = [0.7468702804430815, 0.23857177347041425, 0.012228355419368142];

describe('músicas', () => {
  it('48 músicas, 12 por estilo, determinísticas e dentro dos limites', () => {
    expect(SONGS).toHaveLength(STYLES.length * PER_STYLE);
    expect(generateSongs()).toEqual(generateSongs());
    expect(SONG_X[0]).toEqual([0.83, 0.78, 0.04, 0.19, 2.4, 134, -4.4, 62]);
    expect(SONG_X.at(-1)).toEqual([0.78, 0.63, 0.12, 0.33, 3.2, 91, -3.3, 77]);
    for (const row of SONG_X) {
      row.forEach((v, j) => {
        const c = SONG_COLS[j];
        expect(v).toBeGreaterThanOrEqual(c?.lo ?? -Infinity);
        expect(v).toBeLessThanOrEqual(c?.hi ?? Infinity);
      });
    }
    expect(SONGS.filter((s) => s.style === 0)).toHaveLength(PER_STYLE);
    expect(generateSongs(0)).toEqual([]);
  });

  it('o gerador do Python é montado com as mesmas constantes', () => {
    expect(PY_SONGS_GEN).toContain(`semente=${SONG_SEED}`);
    expect(PY_SONGS_GEN).toContain(`por_estilo=${PER_STYLE}`);
    for (const c of SONG_COLS) expect(PY_SONGS_GEN).toContain(`"${c.key}"`);
    for (const s of STYLES) {
      expect(PY_SONGS_GEN).toContain(`"${s.name}":`);
      expect(PY_SONGS_GEN).toContain(`[${s.mean.join(', ')}]`);
      expect(PY_SONGS_GEN).toContain(`[${s.sd.join(', ')}]`);
    }
    expect(PY_SONGS_GEN).toContain(`CASAS = [${SONG_COLS.map((c) => c.digits).join(', ')}]`);
  });
});

describe('autovetores (Jacobi)', () => {
  it('matriz 2×2 conhecida', () => {
    const { values, vectors } = symEigen([[2, 1], [1, 2]]);
    expect(values[0]).toBeCloseTo(3, 12);
    expect(values[1]).toBeCloseTo(1, 12);
    expect(vectors[0]?.[0]).toBeCloseTo(Math.SQRT1_2, 12);
    expect(vectors[0]?.[1]).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it('S·v = λ·v na covariância das músicas', () => {
    const S = covariance(SONG_X);
    const { values, vectors } = symEigen(S);
    vectors.forEach((v, k) => {
      const Sv = S.map((row) => dot(row, v));
      Sv.forEach((x, i) => expect(x).toBeCloseTo((values[k] ?? 0) * (v[i] ?? 0), 6));
    });
  });

  it('matriz diagonal, zero e vazia', () => {
    expect(symEigen([[1, 0], [0, 5]]).values).toEqual([5, 1]);
    expect(symEigen([[0, 0], [0, 0]]).values).toEqual([0, 0]);
    expect(symEigen([])).toEqual({ values: [], vectors: [] });
  });

  it('covariância usa n − 1 e é simétrica', () => {
    expect(covariance([[1, 2], [3, 6]])).toEqual([[2, 4], [4, 8]]);
    expect(covariance([[1, 2]])).toEqual([[0, 0], [0, 0]]);
  });
});

describe('PCA', () => {
  const f = fitPca(SONG_X);

  it('componentes ortogonais e de comprimento 1', () => {
    for (let a = 0; a < f.components.length; a++) {
      for (let b = 0; b < f.components.length; b++) {
        expect(dot(f.components[a] ?? [], f.components[b] ?? [])).toBeCloseTo(a === b ? 1 : 0, 10);
      }
    }
  });

  it('variância explicada decrescente e somando 1', () => {
    for (let i = 1; i < f.ratio.length; i++) expect(f.ratio[i]).toBeLessThanOrEqual(f.ratio[i - 1] ?? 0);
    expect(f.ratio.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 12);
  });

  it('confere com o scikit-learn: variância explicada, variâncias, componentes (até o sinal) e projeção', () => {
    f.ratio.forEach((v, i) => expect(v).toBeCloseTo(SKL_RATIO[i] ?? 0, 10));
    f.variance.forEach((v, i) => expect(v).toBeCloseTo(SKL_VAR[i] ?? 0, 9));
    for (const [k, ref] of [[0, SKL_PC1], [1, SKL_PC2]] as const) {
      const c = f.components[k] ?? [];
      const sign = Math.sign(dot(c, ref));
      c.forEach((x, j) => expect(x * sign).toBeCloseTo(ref[j] ?? 0, 8));
      const y = project(f, [SONG_X[0] ?? []], 2)[0] ?? [];
      expect((y[k] ?? 0) * sign).toBeCloseTo(SKL_FIRST[k] ?? 0, 8);
    }
    fitPca(SONG_X, false).ratio.slice(0, 3).forEach((v, i) => expect(v).toBeCloseTo(SKL_RAW_RATIO[i] ?? 0, 10));
  });

  it('sem escala, BPM e popularidade dominam a PC1', () => {
    const raw = fitPca(SONG_X, false);
    expect(raw.ratio[0]).toBeGreaterThan(0.7);
    expect(topLoadings(raw.components[0] ?? [], 2).map((l) => SONG_COLS[l.col]?.key)).toEqual(['bpm', 'popularidade']);
  });

  it('coluna constante não gera NaN', () => {
    const X = [[1, 5, 2], [2, 5, 4], [3, 5, 7], [4, 5, 7]];
    for (const std of [true, false]) {
      const p = fitPca(X, std);
      expect([...p.ratio, ...p.variance, ...p.components.flat(), ...project(p, X, 3).flat()].every(Number.isFinite)).toBe(true);
      expect(p.ratio.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 12);
      expect(p.ratio[2]).toBeCloseTo(0, 12);
    }
  });

  it('tudo constante: variância explicada zero, sem dividir por zero', () => {
    const p = fitPca([[3, 3], [3, 3]]);
    expect(p.ratio).toEqual([0, 0]);
    expect(project(p, [[3, 3]], 2)[0]).toEqual([0, 0]);
  });

  it('as 2 primeiras componentes separam os 4 estilos (K-means da aula 18 acerta todos)', () => {
    const Y = project(f, SONG_X, 2);
    expect(Y).toHaveLength(48);
    const km = bestOf(Y, 4);
    expect(purity(km.labels, SONGS.map((s) => s.style), 4)).toBe(1);
  });
});

describe('ajudantes', () => {
  it('cumulative e componentsFor', () => {
    expect(cumulative([0.5, 0.3, 0.2])).toEqual([0.5, 0.8, 1]);
    expect(componentsFor([0.5, 0.3, 0.2], 0.8)).toBe(2);
    expect(componentsFor([0.5, 0.3, 0.2], 0.81)).toBe(3);
    expect(componentsFor([], 0.9)).toBe(0);
    expect(componentsFor(fitPca(SONG_X).ratio, 0.9)).toBe(4);
  });

  it('varianceAlong é máxima na direção da PC1 (energia × acústica: 135°)', () => {
    const Z = SONG_X.map((r) => [r[1] ?? 0, r[2] ?? 0]);
    const f2 = fitPca(Z);
    expect(covariance(project(f2, Z, 1))[0]?.[0]).toBeCloseTo(f2.variance[0] ?? 0, 10);
    const Sz = covariance(Z.map((z) => z.map((v, j) => (v - (f2.mean[j] ?? 0)) / (f2.scale[j] ?? 1))));
    const best = angleOf(f2.components[0] ?? []);
    expect(best).toBeCloseTo(135, 6);
    for (let d = 0; d < 180; d += 5) expect(varianceAlong(Sz, d)).toBeLessThanOrEqual(varianceAlong(Sz, best) + 1e-12);
    expect(varianceAlong(Sz, best)).toBeCloseTo(1.9406085000952222, 8);
  });

  it('angleOf fica entre 0° e 180°', () => {
    expect(angleOf([1, 0])).toBe(0);
    expect(angleOf([0, 1])).toBe(90);
    expect(angleOf([-1, -1])).toBeCloseTo(45, 12);
  });

  it('topLoadings ordena pelo módulo', () => {
    expect(topLoadings([0.1, -0.9, 0.5], 2)).toEqual([
      { col: 1, weight: -0.9 },
      { col: 2, weight: 0.5 },
    ]);
  });

  it('purity', () => {
    expect(purity([0, 0, 1, 1], [5, 5, 6, 6], 2)).toBe(1);
    expect(purity([0, 0, 0, 0], [5, 5, 6, 6], 2)).toBe(0.5);
    expect(purity([], [], 2)).toBe(0);
  });
});
