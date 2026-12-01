import { describe, expect, it } from 'vitest';
import { PY_ORDERS } from '../lessons/py/l5';
import {
  CLEAN,
  ORDERS,
  OUTLIER_MIN,
  RAW,
  TRAIN_SIZE,
  cleanText,
  districtNames,
  evaluate,
  evaluateGd,
  fitLinear,
  fmt,
  gradientDescent,
  mae,
  mean,
  median,
  predict,
  prepare,
  problemsOf,
  solveLinear,
  spreads,
  standardize,
  titleCase,
  type Order,
} from './delivery';

const order = (over: Partial<Order> = {}): Order => ({
  distance: 3,
  district: 'Moema',
  hour: 12,
  rain: false,
  items: 2,
  prep: 20,
  minutes: 40,
  ...over,
});

describe('dados dos pedidos', () => {
  it('tem 24 pedidos, 18 de treino, e os problemas plantados', () => {
    expect(ORDERS).toHaveLength(24);
    expect(TRAIN_SIZE).toBe(18);
    const all = ORDERS.flatMap(problemsOf);
    expect(all.filter((p) => p === 'faltante')).toHaveLength(5);
    expect(all.filter((p) => p === 'outlier')).toHaveLength(1);
    expect(all.filter((p) => p === 'unidade')).toHaveLength(2);
    expect(all.filter((p) => p === 'texto')).toHaveLength(4);
  });

  it('o teste não tem faltantes nem outlier (a comparação é sempre nos mesmos 6 pedidos)', () => {
    const test = ORDERS.slice(TRAIN_SIZE);
    expect(test.every((o) => o.prep !== null && o.minutes <= OUTLIER_MIN)).toBe(true);
  });

  it('o Python da aula tem exatamente os mesmos números', () => {
    const rows = [...PY_ORDERS.matchAll(/^\s{4}\((.+)\),$/gm)].map((m) => m[1] ?? '');
    expect(rows).toHaveLength(ORDERS.length);
    rows.forEach((line, i) => {
      const o = ORDERS[i];
      const parts = line.match(/^([\d.]+), "(.*)", (\d+), "(sim|não)", (\d+), (np\.nan|\d+), (\d+)$/);
      expect(parts, line).not.toBeNull();
      if (!parts || !o) return;
      expect(Number(parts[1])).toBe(o.distance);
      expect(parts[2]).toBe(o.district);
      expect(Number(parts[3])).toBe(o.hour);
      expect(parts[4] === 'sim').toBe(o.rain);
      expect(Number(parts[5])).toBe(o.items);
      expect(parts[6] === 'np.nan' ? null : Number(parts[6])).toBe(o.prep);
      expect(Number(parts[7])).toBe(o.minutes);
    });
  });
});

describe('texto', () => {
  it('cleanText tira espaços e passa para minúsculas', () => {
    expect(cleanText('  PINHEIROS ')).toBe('pinheiros');
    expect(cleanText('Tatuapé')).toBe('tatuapé');
    expect(cleanText('')).toBe('');
  });

  it('titleCase põe maiúscula em cada palavra, com acento', () => {
    expect(titleCase('tatuapé')).toBe('Tatuapé');
    expect(titleCase('vila madalena')).toBe('Vila Madalena');
    expect(titleCase('')).toBe('');
  });

  it('problemsOf aponta cada tipo de problema e nada num pedido limpo', () => {
    expect(problemsOf(order())).toEqual([]);
    expect(problemsOf(order({ district: 'moema' }))).toEqual(['texto']);
    expect(problemsOf(order({ district: 'Moema ' }))).toEqual(['texto']);
    expect(problemsOf(order({ distance: 4300 }))).toEqual(['unidade']);
    expect(problemsOf(order({ prep: null }))).toEqual(['faltante']);
    expect(problemsOf(order({ minutes: 600 }))).toEqual(['outlier']);
    expect(problemsOf(order({ minutes: OUTLIER_MIN }))).toEqual([]);
  });

  it('districtNames: 4 bairros limpos, 8 jeitos de escrever sujos', () => {
    expect(districtNames(true)).toEqual(['moema', 'pinheiros', 'santana', 'tatuapé']);
    expect(districtNames(false)).toHaveLength(8);
    expect(districtNames(true, [])).toEqual([]);
  });
});

describe('estatística', () => {
  it('median: ímpar, par, vazio', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([7])).toBe(7);
    expect(median([])).toBeNaN();
  });

  it('median não muda o array original', () => {
    const v = [3, 1, 2];
    median(v);
    expect(v).toEqual([3, 1, 2]);
  });

  it('mean e mae', () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(mean([])).toBeNaN();
    expect(mae([10, 20], [12, 17])).toBe(2.5);
    expect(mae([5], [5])).toBe(0);
    expect(mae([], [])).toBeNaN();
  });

  it('fmt usa vírgula decimal', () => {
    expect(fmt(3.456)).toBe('3,5');
    expect(fmt(3.456, 2)).toBe('3,46');
  });
});

describe('álgebra', () => {
  it('solveLinear resolve um sistema 2×2 e um que precisa trocar linhas', () => {
    const x = solveLinear([[2, 1], [1, 3]], [5, 10]);
    expect(x?.[0]).toBeCloseTo(1);
    expect(x?.[1]).toBeCloseTo(3);
    const y = solveLinear([[0, 1], [1, 0]], [2, 3]);
    expect(y).toEqual([3, 2]);
  });

  it('solveLinear devolve null para matriz singular e [] para sistema vazio', () => {
    expect(solveLinear([[1, 2], [2, 4]], [1, 2])).toBeNull();
    expect(solveLinear([], [])).toEqual([]);
  });

  it('fitLinear recupera uma reta exata com duas features', () => {
    const X = [[1, 0], [0, 1], [1, 1], [2, 3], [3, 1]];
    const y = X.map(([a = 0, b = 0]) => 5 + 2 * a - 3 * b);
    const beta = fitLinear(X, y);
    expect(beta[0]).toBeCloseTo(5);
    expect(beta[1]).toBeCloseTo(2);
    expect(beta[2]).toBeCloseTo(-3);
    predict(beta, X).forEach((p, i) => expect(p).toBeCloseTo(y[i] ?? 0));
  });

  it('fitLinear ainda responde com colunas repetidas (ridge minúsculo)', () => {
    const X = [[1, 1], [2, 2], [3, 3]];
    const beta = fitLinear(X, [2, 4, 6]);
    expect(beta.every(Number.isFinite)).toBe(true);
    predict(beta, X).forEach((p, i) => expect(p).toBeCloseTo([2, 4, 6][i] ?? 0, 3));
  });

  it('fitLinear sem features é a média; predict sem linhas é vazio', () => {
    expect(fitLinear([[], [], []], [1, 2, 6])[0]).toBeCloseTo(3);
    expect(predict([1, 2], [])).toEqual([]);
  });
});

describe('prepare', () => {
  it('dados crus: apaga faltantes, mantém outlier e metros, sem bairro', () => {
    const p = prepare(RAW);
    expect(p.trainY).toHaveLength(13);
    expect(p.trainY).toContain(600);
    expect(Math.max(...p.trainX.map((r) => r[0] ?? 0))).toBeGreaterThan(1000);
    expect(p.columns).toEqual(['distancia_km', 'hora', 'chovendo', 'itens', 'tempo_preparo_min']);
    expect(p.testY).toHaveLength(6);
  });

  it('limpo: mediana do treino sem o outlier, km, one-hot com 3 colunas', () => {
    const p = prepare(CLEAN);
    expect(p.trainY).toHaveLength(17);
    expect(p.trainY.every((m) => m <= OUTLIER_MIN)).toBe(true);
    expect(p.prepMedian).toBe(21);
    expect(p.trainX.every((r) => (r[0] ?? 0) < 100)).toBe(true);
    expect(p.testX.every((r) => (r[0] ?? 0) < 100)).toBe(true);
    expect(p.categories).toEqual(['moema', 'pinheiros', 'santana', 'tatuapé']);
    expect(p.columns.slice(5)).toEqual(['bairro_pinheiros', 'bairro_santana', 'bairro_tatuapé']);
    expect(p.trainX.every((r) => Number.isFinite(r[4]))).toBe(true);
    p.trainX.forEach((r) => expect(r.slice(5).reduce((s, v) => s + v, 0)).toBeLessThanOrEqual(1));
  });

  it('códigos: um número por bairro, 0 para bairro que o treino não viu', () => {
    const p = prepare({ ...CLEAN, district: 'codes', fixText: false });
    const codes = p.testX.map((r) => r[5]);
    expect(codes).toContain(0); // "santana" minúsculo só aparece no teste
    expect(Math.max(...p.trainX.map((r) => r[5] ?? 0))).toBe(p.categories.length);
  });

  it('a mediana e as categorias vêm só do treino', () => {
    const orders = [order({ prep: 10 }), order({ prep: null }), order({ prep: 30, district: 'Santana' })];
    const extraTest = order({ prep: 1000, district: 'Tatuapé' });
    const p = prepare({ ...CLEAN, removeOutlier: false }, [...orders, extraTest], 3);
    expect(p.prepMedian).toBe(20);
    expect(p.categories).toEqual(['moema', 'santana']);
    expect(p.testX[0]?.slice(5)).toEqual([0]);
  });

  it('treino vazio não quebra', () => {
    const p = prepare(CLEAN, [], 0);
    expect(p.trainX).toEqual([]);
    expect(p.prepMedian).toBeNaN();
  });
});

describe('evaluate', () => {
  it('cada etapa da limpeza diminui o erro', () => {
    const raw = evaluate(RAW).mae;
    const base = { ...CLEAN, district: 'none' as const, fixText: false };
    const keepOutlier = evaluate({ ...base, removeOutlier: false }).mae;
    const drop = evaluate({ ...base, missing: 'drop' }).mae;
    const medianFill = evaluate(base).mae;
    const codes = evaluate({ ...CLEAN, district: 'codes' }).mae;
    const dirtyHot = evaluate({ ...CLEAN, fixText: false }).mae;
    const clean = evaluate(CLEAN).mae;
    expect(raw).toBeGreaterThan(40);
    expect(keepOutlier).toBeGreaterThan(40);
    expect(medianFill).toBeLessThan(drop);
    expect(clean).toBeLessThan(codes);
    expect(clean).toBeLessThan(dirtyHot);
    expect(clean).toBeLessThan(medianFill);
    expect(clean).toBeCloseTo(3.78, 2);
  });

  it('devolve previsão, real e tamanho do treino', () => {
    const e = evaluate(CLEAN);
    expect(e.pred).toHaveLength(6);
    expect(e.testY).toEqual(ORDERS.slice(TRAIN_SIZE).map((o) => o.minutes));
    expect(e.trainRows).toBe(17);
    expect(e.mae).toBeCloseTo(mae(e.pred, e.testY));
  });
});

describe('escala e gradiente', () => {
  it('standardize: média 0 e desvio 1 no treino; teste usa os números do treino', () => {
    const s = standardize([[1, 10], [3, 10], [5, 10]], [[7, 20]]);
    expect(s.means).toEqual([3, 10]);
    expect(s.sds[0]).toBeCloseTo(Math.sqrt(8 / 3));
    expect(s.sds[1]).toBe(1); // coluna constante: desvio 0 vira 1 para não dividir por zero
    expect(s.train.map((r) => r[0] ?? 0).reduce((a, b) => a + b, 0)).toBeCloseTo(0);
    expect(s.test[0]?.[0]).toBeCloseTo(4 / Math.sqrt(8 / 3));
    expect(s.test[0]?.[1]).toBe(10);
    expect(standardize([], []).means).toEqual([]);
  });

  it('spreads: desvio de cada coluna numérica, com a distância já em km', () => {
    const sd = spreads();
    expect(sd).toHaveLength(5);
    expect(sd[0]).toBeLessThan(5);
    expect(sd[4]).toBeGreaterThan(sd[2] ?? 0);
  });

  it('gradientDescent converge numa reta simples e acusa divergência', () => {
    const X = [[0], [1], [2], [3]];
    const y = [1, 3, 5, 7];
    const beta = gradientDescent(X, y, 0.1, 2000);
    expect(beta?.[0]).toBeCloseTo(1, 3);
    expect(beta?.[1]).toBeCloseTo(2, 3);
    expect(gradientDescent(X, y, 5, 100)).toBeNull();
    expect(gradientDescent(X, y, 0.1, 0)).toEqual([0, 0]);
    expect(gradientDescent([], [], 0.1, 10)).toEqual([0]);
  });

  it('evaluateGd: sem escala diverge com η = 0,1; padronizado chega perto da melhor reta', () => {
    const raw = evaluateGd(CLEAN, false, 0.1, 100);
    expect(raw.mae).toBeNull();
    expect(raw.pred).toBeNull();
    expect(raw.means).toEqual([]);
    const slow = evaluateGd(CLEAN, false, 0.001, 100);
    expect(slow.mae).not.toBeNull();
    expect(slow.mae ?? 0).toBeGreaterThan(slow.exactMae + 2);
    const scaled = evaluateGd(CLEAN, true, 0.1, 100);
    expect(scaled.mae ?? Infinity).toBeLessThan(scaled.exactMae + 0.2);
    expect(scaled.exactMae).toBeCloseTo(evaluate(CLEAN).mae);
    expect(scaled.means).toHaveLength(scaled.columns.length);
  });
});
