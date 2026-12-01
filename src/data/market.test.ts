import { describe, expect, it } from 'vitest';
import {
  ALWAYS_UP,
  alwaysUp,
  applyScaler,
  buildDataset,
  DATES,
  evaluate,
  FEATURES,
  fitLogistic,
  fitScaler,
  generatePrices,
  hitRate,
  LEAK_EVAL,
  LEAKY_FEATURES,
  pctChange,
  predictLogistic,
  PRICES,
  REPEAT_YESTERDAY,
  repeatYesterday,
  rollingMean,
  rollingStd,
  ROWS,
  SHUFFLED_EVAL,
  SHUFFLED_SPLIT,
  shuffledSplit,
  TIME_EVAL,
  TIME_SPLIT,
  timeSplit,
  tradingDays,
} from './market';

describe('tradingDays', () => {
  it('pula sábado e domingo', () => {
    expect(tradingDays('2025-01-02', 4)).toEqual(['2025-01-02', '2025-01-03', '2025-01-06', '2025-01-07']);
  });

  it('começando num sábado, o primeiro pregão é segunda', () => {
    expect(tradingDays('2025-01-04', 1)).toEqual(['2025-01-06']);
    expect(tradingDays('2025-01-04', 0)).toEqual([]);
  });
});

describe('generatePrices', () => {
  it('é determinístico e tem centavos', () => {
    expect(generatePrices(30, 5)).toEqual(generatePrices(30, 5));
    for (const p of generatePrices(100, 5)) expect(Math.round(p * 100) / 100).toBeCloseTo(p, 10);
  });

  it('sem fases, anda sem tendência; n = 0 dá lista vazia', () => {
    expect(generatePrices(10, 1, 20, [])).toHaveLength(10);
    expect(generatePrices(0)).toEqual([]);
  });

  it('bate com o que o Python da aula imprime (passo 1)', () => {
    expect(PRICES).toHaveLength(250);
    expect(PRICES.slice(0, 3)).toEqual([36.46, 36.54, 37.06]);
    expect(PRICES.at(-1)).toBe(32.71); // "último: 2025-12-17 a R$ 32.71"
    expect(DATES.at(-1)).toBe('2025-12-17');
    expect(Math.min(...PRICES)).toBe(27.7);
    expect(Math.max(...PRICES)).toBe(39.62);
  });
});

describe('pctChange', () => {
  it('o primeiro dia não tem retorno', () => {
    const r = pctChange([10, 11, 9.9]);
    expect(r[0]).toBeNull();
    expect(r[1]).toBeCloseTo(0.1, 12);
    expect(r[2]).toBeCloseTo(-0.1, 12);
  });

  it('lista vazia e preço zero', () => {
    expect(pctChange([])).toEqual([]);
    expect(pctChange([0, 5])).toEqual([null, null]);
  });
});

describe('rollingMean', () => {
  it('os primeiros dias não têm histórico suficiente', () => {
    expect(rollingMean([1, 2, 3, 4], 3)).toEqual([null, null, 2, 3]);
  });

  it('janela maior que a série, ou janela inválida, dá só null', () => {
    expect(rollingMean([1, 2], 5)).toEqual([null, null]);
    expect(rollingMean([1, 2], 0)).toEqual([null, null]);
    expect(rollingMean([], 3)).toEqual([]);
  });
});

describe('rollingStd', () => {
  it('desvio amostral (ddof = 1) da janela', () => {
    const s = rollingStd([2, 4, 4, 4, 5, 5, 7, 9], 8);
    expect(s.slice(0, 7).every((v) => v === null)).toBe(true);
    expect(s[7]).toBeCloseTo(Math.sqrt(32 / 7), 12);
  });

  it('janela com buraco ou janela menor que 2 dá null', () => {
    expect(rollingStd([null, 1, 3], 2)).toEqual([null, null, Math.sqrt(2)]);
    expect(rollingStd([1, 2, 3], 1)).toEqual([null, null, null]);
  });
});

describe('buildDataset', () => {
  it('só entram dias com 20 pregões de histórico e com amanhã', () => {
    expect(ROWS).toHaveLength(229);
    expect(ROWS[0]?.t).toBe(20);
    expect(ROWS.at(-1)?.t).toBe(248);
  });

  it('o rótulo é o retorno de amanhã; as features são só do passado', () => {
    const r = ROWS[0];
    const p = (i: number) => PRICES[i] ?? 0;
    expect(r?.next).toBeCloseTo(p(21) / p(20) - 1, 12);
    expect(r?.up).toBe(p(21) > p(20));
    expect(r?.ret).toBeCloseTo(p(20) / p(19) - 1, 12);
    // Cortar o futuro não muda as features do dia 100.
    const cut = buildDataset(PRICES.slice(0, 102));
    const a = cut.find((x) => x.t === 100);
    const b = ROWS.find((x) => x.t === 100);
    expect(a).toEqual(b);
  });

  it('série curta demais dá tabela vazia', () => {
    expect(buildDataset(PRICES.slice(0, 21))).toEqual([]);
    expect(buildDataset([])).toEqual([]);
  });
});

describe('splits', () => {
  it('no tempo: o teste é o fim da série', () => {
    expect(timeSplit(5, 2)).toEqual({ train: [0, 1, 2], test: [3, 4] });
    expect(timeSplit(3, 0)).toEqual({ train: [0, 1, 2], test: [] });
    expect(timeSplit(2, 5)).toEqual({ train: [], test: [0, 1] });
  });

  it('embaralhado: é uma partição, determinística', () => {
    const s = shuffledSplit(50, 10, 3);
    expect(s).toEqual(shuffledSplit(50, 10, 3));
    expect(s.test).toHaveLength(10);
    expect([...s.train, ...s.test].sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i));
    expect(shuffledSplit(0, 3)).toEqual({ train: [], test: [] });
  });

  it('o embaralhado espalha o teste pelo ano todo', () => {
    expect(SHUFFLED_SPLIT.test[0]).toBe(7);
    expect(SHUFFLED_SPLIT.test.at(-1)).toBe(227);
    expect(TIME_SPLIT.test[0]).toBe(169);
  });
});

describe('fitScaler e fitLogistic', () => {
  it('padroniza com média e desvio populacional; coluna constante não divide por zero', () => {
    const s = fitScaler([
      [1, 5],
      [3, 5],
    ]);
    expect(s).toEqual({ mean: [2, 5], scale: [1, 1] });
    expect(applyScaler(s, [[3, 5]])).toEqual([[1, 0]]);
    expect(fitScaler([])).toEqual({ mean: [], scale: [] });
  });

  it('aprende uma separação simples', () => {
    const X = [[-2], [-1], [-0.5], [0.5], [1], [2]];
    const y = [false, false, false, true, true, true];
    const m = fitLogistic(X, y);
    expect(m.w[0]).toBeGreaterThan(0);
    expect(predictLogistic(m, X)).toEqual(y);
  });

  it('a penalidade L2 deixa os pesos finitos mesmo com dados separáveis; sem dados, zeros', () => {
    const m = fitLogistic([[-1], [1]], [false, true]);
    expect(Number.isFinite(m.w[0] ?? NaN)).toBe(true);
    expect(fitLogistic([], [])).toEqual({ w: [], b: 0 });
  });
});

describe('hitRate e baselines', () => {
  it('fração de acertos; vazio dá 0', () => {
    expect(hitRate([true, false, true], [true, true, true])).toBeCloseTo(2 / 3, 12);
    expect(hitRate([], [])).toBe(0);
  });

  it('baselines nos últimos 60 pregões (bate com o passo 4 do Python)', () => {
    expect(ALWAYS_UP).toBeCloseTo(31 / 60, 12); // "sempre sobe: 51.7%"
    expect(REPEAT_YESTERDAY).toBeCloseTo(32 / 60, 12); // "repete ontem: 53.3%"
    expect(alwaysUp(ROWS, [])).toBe(0);
    expect(repeatYesterday(ROWS, [])).toBe(0);
  });
});

describe('evaluate (os números do laboratório e do Python)', () => {
  it('no tempo, o modelo fica perto de 50%', () => {
    expect(TIME_EVAL.trainAcc).toBeCloseTo(102 / 169, 12); // "treino 60.4%"
    expect(TIME_EVAL.testAcc).toBeCloseTo(29 / 60, 12); // "teste 48.3%"
    expect(TIME_EVAL.testPred).toHaveLength(60);
  });

  it('embaralhado parece melhor', () => {
    expect(SHUFFLED_EVAL.testAcc).toBeCloseTo(39 / 60, 12); // "teste 65.0%"
    expect(SHUFFLED_EVAL.testAcc).toBeGreaterThan(TIME_EVAL.testAcc);
  });

  it('com o retorno de amanhã como feature, acerta tudo', () => {
    expect(LEAKY_FEATURES).toEqual([...FEATURES, 'next']);
    expect(LEAK_EVAL.testAcc).toBe(1); // "modelo com o bug: 100.0%"
  });

  it('é determinístico', () => {
    expect(evaluate(ROWS, TIME_SPLIT)).toEqual(TIME_EVAL);
  });
});
