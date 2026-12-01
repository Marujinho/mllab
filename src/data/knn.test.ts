import { describe, expect, it } from 'vitest';
import { PY_GEN } from '../lessons/py/l15';
import {
  accuracy,
  bestK,
  columnShare,
  distance,
  fit,
  fitScaler,
  generateSamples,
  K_VALUES,
  kCurve,
  KNN_SEED,
  KNN_TEST,
  KNN_TRAIN,
  matchChance,
  neighbors,
  predict,
  SAMPLES,
  squaredDiffs,
  TEST,
  toVec,
  TRAIN,
  transform,
  vote,
  type Sample,
} from './knn';

const s = (km: number, common: number, match: boolean): Sample => ({ km, common, match });

describe('dados', () => {
  it('180 swipes determinísticos: 120 de treino e 60 de teste', () => {
    expect(SAMPLES).toHaveLength(KNN_TRAIN + KNN_TEST);
    expect(TRAIN).toHaveLength(120);
    expect(TEST).toHaveLength(60);
    expect(TRAIN.concat(TEST)).toEqual(SAMPLES);
    expect(generateSamples()).toEqual(SAMPLES);
    expect(generateSamples(5, KNN_SEED + 1)).not.toEqual(SAMPLES.slice(0, 5));
  });

  it('colunas nos limites: km de 0,5 a 25 com três casas, interesses de 0 a 3', () => {
    for (const r of SAMPLES) {
      expect(r.km).toBeGreaterThanOrEqual(0.5);
      expect(r.km).toBeLessThanOrEqual(25);
      expect(Math.round(r.km * 1000) / 1000).toBe(r.km);
      expect([0, 1, 2, 3]).toContain(r.common);
    }
    expect(TRAIN.filter((r) => r.match)).toHaveLength(45);
    expect(TEST.filter((r) => r.match)).toHaveLength(27);
  });

  it('nenhum swipe repetido no treino (senão k = 1 não teria como acertar tudo)', () => {
    const keys = TRAIN.map((r) => `${r.km}|${r.common}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('matchChance: mais interesses sobe, mais km desce, sempre entre 3% e 95%', () => {
    expect(matchChance(1, 3)).toBeGreaterThan(matchChance(1, 0));
    expect(matchChance(2, 2)).toBeGreaterThan(matchChance(20, 2));
    expect(matchChance(25, 0)).toBe(0.03);
    expect(matchChance(0, 9)).toBe(0.95);
  });

  it('o Python gera com a mesma semente, o mesmo tamanho e a mesma fórmula', () => {
    expect(PY_GEN).toContain(`n=${KNN_TRAIN + KNN_TEST}, semente=${KNN_SEED}`);
    expect(PY_GEN).toContain('arred(0.5 + 24.5 * u * u, 3)');
    expect(PY_GEN).toContain('math.floor(g.uniforme() * 4)');
    expect(PY_GEN).toContain('min(0.95, max(0.03, 0.12 + 0.26 * comum - 0.015 * km))');
  });
});

describe('distância', () => {
  it('Pitágoras coluna a coluna', () => {
    expect(distance([0, 0], [3, 4])).toBe(5);
    expect(distance([2, 1], [2, 1])).toBe(0);
    expect(squaredDiffs([5, 3], [2, 1])).toEqual([9, 4]);
    expect(distance([], [])).toBe(0);
  });

  it('fitScaler e transform: média 0, desvio 1 (populacional, como o StandardScaler)', () => {
    const sc = fitScaler([
      [0, 10],
      [2, 30],
    ]);
    expect(sc).toEqual({ mean: [1, 20], sd: [1, 10] });
    expect(transform(sc, [2, 10])).toEqual([1, -1]);
  });

  it('coluna constante ou lista vazia não gera NaN nem Infinity', () => {
    const sc = fitScaler([
      [3, 1],
      [3, 2],
    ]);
    expect(sc.sd[0]).toBe(1);
    expect(transform(sc, [5, 1]).every(Number.isFinite)).toBe(true);
    expect(fitScaler([])).toEqual({ mean: [], sd: [] });
  });
});

describe('vizinhos e voto', () => {
  const X = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [5, 5],
  ];

  it('neighbors ordena por distância; empate: quem vem antes no treino', () => {
    expect(neighbors(X, [0, 0], 3).map((n) => n.index)).toEqual([0, 1, 2]);
    // [1, 0] e [-1, 0] estão a 1 de [0, 0]: o índice 1 vem antes do 2, sempre
    expect(neighbors(X.slice(1), [0, 0], 1).map((n) => n.index)).toEqual([0]);
    expect(neighbors([X[2] ?? [], X[1] ?? []], [0, 0], 1).map((n) => n.index)).toEqual([0]);
  });

  it('neighbors limita k a [0, n]', () => {
    expect(neighbors(X, [0, 0], 0)).toEqual([]);
    expect(neighbors(X, [0, 0], -2)).toEqual([]);
    expect(neighbors(X, [0, 0], 99)).toHaveLength(4);
    expect(neighbors([], [0, 0], 3)).toEqual([]);
  });

  it('vote: maioria; empate ou nenhum voto dá "sem match"', () => {
    expect(vote([true, true, false])).toEqual({ yes: 2, n: 3, match: true });
    expect(vote([true, false])).toEqual({ yes: 1, n: 2, match: false });
    expect(vote([])).toEqual({ yes: 0, n: 0, match: false });
  });

  it('empate é determinístico: mesma entrada, mesma resposta, em qualquer ordem de chamada', () => {
    const train = [s(1, 0, true), s(3, 0, false), s(10, 3, true)];
    const m = fit(train, false);
    const p1 = predict(m, { km: 2, common: 0 }, 1);
    const p2 = predict(m, { km: 2, common: 0 }, 1);
    expect(p1).toEqual(p2);
    expect(p1.near.map((n) => n.index)).toEqual([0]); // 1 km e 3 km estão a 1 de 2 km: vence o primeiro
    expect(p1.match).toBe(true);
    expect(predict(m, { km: 2, common: 0 }, 2).match).toBe(false); // um voto para cada lado
  });
});

describe('o modelo', () => {
  it('k = 1 acerta 100% no treino, com e sem escala', () => {
    expect(accuracy(fit(TRAIN, true), TRAIN, 1)).toBe(1);
    expect(accuracy(fit(TRAIN, false), TRAIN, 1)).toBe(1);
  });

  it('k = treino inteiro responde sempre a maioria ("sem match")', () => {
    const m = fit(TRAIN, true);
    expect(predict(m, { km: 1, common: 3 }, TRAIN.length).match).toBe(false);
    expect(accuracy(m, TEST, TRAIN.length)).toBeCloseTo(TEST.filter((r) => !r.match).length / TEST.length);
  });

  it('a curva por k: decora em 1, melhor no meio, borra no fim (igual ao scikit-learn)', () => {
    const c = kCurve(K_VALUES);
    expect(c.map((p) => Math.round(p.train * 100))).toEqual([100, 84, 84, 80, 80, 79, 78, 81, 80, 79, 79, 63, 63]);
    expect(c.map((p) => Math.round(p.test * 100))).toEqual([78, 85, 78, 82, 85, 85, 87, 88, 90, 88, 88, 55, 55]);
    expect(bestK(c)).toBe(31);
    expect(bestK([])).toBe(0);
    expect(bestK([{ k: 3, train: 1, test: 0.8 }, { k: 5, train: 1, test: 0.8 }])).toBe(3);
  });

  it('accuracy de lista vazia é NaN', () => {
    expect(accuracy(fit(TRAIN, true), [], 3)).toBeNaN();
  });
});

describe('escala', () => {
  it('sem escala, a coluna maior (km) domina a distância; padronizado, cada uma pesa metade', () => {
    const raw = columnShare(TRAIN.map(toVec));
    const z = columnShare(fit(TRAIN, true).X);
    expect(raw[0]).toBeGreaterThan(0.95);
    expect(z[0]).toBeCloseTo(0.5, 9);
    expect(z[1]).toBeCloseTo(0.5, 9);
    expect(columnShare([])).toEqual([]);
    expect(columnShare([[1, 2], [1, 2]])).toEqual([0, 0]);
  });

  it('escala muda quem é vizinho e a previsão do swipe de 5 km com 3 interesses', () => {
    const who = { km: 5, common: 3 };
    const k = bestK(kCurve(K_VALUES));
    const z = predict(fit(TRAIN, true), who, k);
    const raw = predict(fit(TRAIN, false), who, k);
    expect(z.match).toBe(true);
    expect(raw.match).toBe(false);
    const threes = (p: typeof z) => p.near.filter((n) => TRAIN[n.index]?.common === 3).length;
    expect(threes(z)).toBeGreaterThan(threes(raw));
  });

  it('padronizado acerta mais no teste que sem escala no melhor k', () => {
    const i = K_VALUES.indexOf(31);
    expect(kCurve(K_VALUES, true)[i]?.test).toBeGreaterThan((kCurve(K_VALUES, false)[i]?.test ?? 1) + 0.15);
  });

  it('a curva rápida é igual a chamar accuracy para cada k, e a padrão sai do cache', () => {
    for (const scaled of [true, false]) {
      const m = fit(TRAIN, scaled);
      const slow = K_VALUES.map((k) => ({ k, train: accuracy(m, TRAIN, k), test: accuracy(m, TEST, k) }));
      expect(kCurve([...K_VALUES], scaled)).toEqual(slow);
      expect(kCurve(K_VALUES, scaled)).toEqual(slow);
      expect(kCurve(K_VALUES, scaled)).toBe(kCurve(K_VALUES, scaled));
    }
  });
});
