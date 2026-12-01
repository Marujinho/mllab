import { describe, expect, it } from 'vitest';
import { PY_FLATS } from '../lessons/py/l14';
import {
  BOOST_DEPTH,
  FLATS,
  FLAT_FEATURES,
  FLAT_N,
  FLAT_SEED,
  FLAT_TEST,
  FLAT_TRAIN,
  FLAT_TRAIN_SIZE,
  LEARNING_RATES,
  MAX_ROUNDS,
  XF_TEST,
  XF_TRAIN,
  YF_TEST,
  YF_TRAIN,
  bestRound,
  boost,
  boostPredict,
  brl,
  flatRule,
  generateFlats,
  mean,
  residuals,
  rmse,
  signedBrl,
} from './boosting';

describe('apartamentos', () => {
  it('200 apartamentos: 150 de treino e 50 de teste, sempre os mesmos', () => {
    expect(FLATS).toHaveLength(FLAT_N);
    expect(FLAT_TRAIN).toHaveLength(FLAT_TRAIN_SIZE);
    expect(FLAT_TEST).toHaveLength(50);
    expect(generateFlats()).toEqual(FLATS);
    // As mesmas linhas que o Python da aula gera (df.iloc[0] e df.iloc[199]).
    expect(FLATS[0]).toEqual({ area: 25, rooms: 1, metro: 650, floor: 8, rent: 1500 });
    expect(FLATS[199]).toEqual({ area: 52, rooms: 2, metro: 2150, floor: 17, rent: 2360 });
    expect(Math.round(mean(YF_TRAIN))).toBe(3286);
  });

  it('valores dentro das faixas dos controles, aluguel em dezenas de reais', () => {
    for (const f of FLATS) {
      for (const x of FLAT_FEATURES) {
        expect(f[x.key]).toBeGreaterThanOrEqual(x.min);
        expect(f[x.key]).toBeLessThanOrEqual(x.max);
      }
      expect(f.rent % 10).toBe(0);
      expect(f.rent).toBeGreaterThan(0);
    }
  });

  it('o Python da aula usa o mesmo gerador, a mesma semente e o mesmo corte', () => {
    expect(PY_FLATS).toContain(`def gerar_apartamentos(n=${FLAT_N}, semente=${FLAT_SEED}):`);
    expect(PY_FLATS).toContain(`df.iloc[:${FLAT_TRAIN_SIZE}]`);
    expect(PY_FLATS).toContain('bruto = 500 + 30 * area + 200 * (quartos - 1) + perto + 15 * andar + 300 * g.normal()');
    for (const f of FLAT_FEATURES) expect(PY_FLATS).toContain(`"${f.py}"`);
  });
});

describe('peças do boosting', () => {
  it('rmse: 0 sem erro, NaN sem dados, usa o menor tamanho', () => {
    expect(rmse([1, 2], [1, 2])).toBe(0);
    expect(rmse([3, 5], [0, 1])).toBeCloseTo(Math.sqrt(12.5));
    expect(rmse([], [])).toBeNaN();
    expect(rmse([2, 99], [0])).toBe(2);
  });

  it('residuals = real − previsto', () => {
    expect(residuals([3000, 2000], [2500, 2500])).toEqual([500, -500]);
    expect(residuals([], [])).toEqual([]);
  });

  it('mean de lista vazia é 0', () => {
    expect(mean([])).toBe(0);
    expect(mean([1, 2, 3])).toBe(2);
  });

  it('bestRound acha o menor, o primeiro em empate', () => {
    expect(bestRound([5, 3, 4, 3])).toBe(1);
    expect(bestRound([])).toBe(0);
  });

  it('textos em R$', () => {
    expect(brl(3285.7)).toBe('R$ 3.286');
    expect(signedBrl(420.4)).toBe('+R$ 420');
    expect(signedBrl(-1447)).toBe('−R$ 1.447');
    expect(flatRule(0, 74, false)).toBe('área ≤ 74 m²');
    expect(flatRule(2, 525, true)).toBe('metrô > 525 m');
    expect(flatRule(7, 1, true)).toBe('');
  });
});

describe('gradient boosting', () => {
  it('rodada 0 é a média; o erro de treino cai a cada rodada', () => {
    const m = boost(XF_TRAIN, YF_TRAIN, MAX_ROUNDS, 0.1, BOOST_DEPTH, XF_TEST, YF_TEST);
    expect(m.trees).toHaveLength(MAX_ROUNDS);
    expect(m.train).toHaveLength(MAX_ROUNDS + 1);
    expect(m.base).toBe(mean(YF_TRAIN));
    expect(m.train[0]).toBe(rmse(YF_TRAIN, YF_TRAIN.map(() => m.base)));
    for (let r = 1; r <= MAX_ROUNDS; r++) expect(m.train[r] ?? Infinity).toBeLessThan((m.train[r - 1] ?? 0) + 1e-9);
    expect((m.train[MAX_ROUNDS] ?? 0) < (m.train[0] ?? 0) / 4).toBe(true);
  });

  it('para toda taxa, o treino nunca piora', () => {
    for (const lr of LEARNING_RATES) {
      const m = boost(XF_TRAIN, YF_TRAIN, 60, lr, BOOST_DEPTH);
      m.train.slice(1).forEach((v, i) => expect(v).toBeLessThan((m.train[i] ?? 0) + 1e-9));
      expect(m.test.every((v) => Number.isNaN(v))).toBe(true); // sem teste, NaN
    }
  });

  it('taxa 0 não muda nada', () => {
    const m = boost(XF_TRAIN, YF_TRAIN, 20, 0, BOOST_DEPTH, XF_TEST, YF_TEST);
    expect(new Set(m.train).size).toBe(1);
    expect(new Set(m.test).size).toBe(1);
    expect(boostPredict(m, XF_TEST[0] ?? [])).toBe(m.base);
  });

  it('com rodadas demais o teste piora (overfitting); a melhor rodada fica no meio', () => {
    const m = boost(XF_TRAIN, YF_TRAIN, MAX_ROUNDS, 0.1, BOOST_DEPTH, XF_TEST, YF_TEST);
    const b = bestRound(m.test);
    expect(b).toBe(48);
    expect(Math.round(m.test[b] ?? 0)).toBe(295);
    expect((m.test[MAX_ROUNDS] ?? 0) > (m.test[b] ?? 0) + 30).toBe(true);
    const fast = boost(XF_TRAIN, YF_TRAIN, MAX_ROUNDS, 1, BOOST_DEPTH, XF_TEST, YF_TEST);
    expect(bestRound(fast.test)).toBeLessThan(b);
  });

  it('boostPredict soma a média e as correções das rodadas, igual ao que o treino acompanha', () => {
    const m = boost(XF_TRAIN, YF_TRAIN, 30, 0.3, BOOST_DEPTH, XF_TEST, YF_TEST);
    expect(boostPredict(m, XF_TRAIN[0] ?? [], 0)).toBe(m.base);
    const preds = XF_TEST.map((x) => boostPredict(m, x, 10));
    expect(rmse(YF_TEST, preds)).toBeCloseTo(m.test[10] ?? 0, 6);
  });

  it('sem nenhum dado, não quebra: média 0 e erros NaN', () => {
    const m = boost([], [], 3, 0.1, 2);
    expect(m.base).toBe(0);
    expect(m.trees).toHaveLength(3);
    expect(boostPredict(m, [1, 1, 1, 1])).toBe(0);
  });
});
