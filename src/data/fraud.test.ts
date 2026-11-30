import { describe, expect, it } from 'vitest';
import {
  accuracy,
  cheapest,
  confusion,
  confusionAt,
  cost,
  COST_FALSE_NEGATIVE,
  FRAUD_COUNT,
  generateTransactions,
  meanFraudAmount,
  precision,
  recall,
  scoreHistogram,
  sweep,
  SWEEP,
  TRANSACTIONS,
  type Transaction,
} from './fraud';

const tx = (fraud: boolean, score: number, amount = 100): Transaction => ({ fraud, score, amount, hour: 12, online: false });

describe('generateTransactions', () => {
  it('é determinístico para a mesma semente', () => {
    expect(generateTransactions(50, 9)).toEqual(generateTransactions(50, 9));
    expect(generateTransactions(50, 9)).not.toEqual(generateTransactions(50, 10));
  });

  it('gera valores no formato esperado', () => {
    for (const t of generateTransactions(500, 3)) {
      expect(t.score).toBeGreaterThanOrEqual(0.001);
      expect(t.score).toBeLessThanOrEqual(0.999);
      expect(Number.isInteger(t.hour) && t.hour >= 0 && t.hour < 24).toBe(true);
      expect(t.amount).toBeGreaterThanOrEqual(10);
      expect(t.amount).toBeLessThanOrEqual(1800);
    }
  });

  it('n = 0 dá lista vazia', () => {
    expect(generateTransactions(0)).toEqual([]);
  });

  it('bate com o que o Python da aula imprime (passos 1 e 4)', () => {
    expect(TRANSACTIONS).toHaveLength(1000);
    expect(FRAUD_COUNT).toBe(19); // "1000 transações, 19 fraudes (1.9%)"
    expect(TRANSACTIONS[0]).toEqual({ fraud: true, score: 0.747, amount: 1641.59, hour: 22, online: true });
    expect(COST_FALSE_NEGATIVE).toBe(981); // "cada fraude que passa custa R$ 981"
    expect(confusionAt(TRANSACTIONS, 0.5)).toEqual({ tp: 14, fp: 12, fn: 5, tn: 969 });
    const best = cheapest(SWEEP);
    expect(best?.threshold).toBe(0.45);
    expect(best?.cost).toBe(2001); // "mais barato: limiar 0.45, custo R$ 2.001"
  });
});

describe('confusion', () => {
  it('conta VP, FP, FN e VN', () => {
    expect(confusion([true, false, false, true, false], [true, true, false, false, false])).toEqual({ tp: 1, fp: 1, fn: 1, tn: 2 });
  });

  it('listas vazias dão tudo zero', () => {
    expect(confusion([], [])).toEqual({ tp: 0, fp: 0, fn: 0, tn: 0 });
  });

  it('usa o menor tamanho quando as listas diferem', () => {
    expect(confusion([true, true, true], [true])).toEqual({ tp: 1, fp: 0, fn: 0, tn: 0 });
  });
});

describe('confusionAt', () => {
  const txs = [tx(true, 0.9), tx(true, 0.3), tx(false, 0.5), tx(false, 0.1)];

  it('bloqueia quando a nota é maior ou igual ao limiar', () => {
    expect(confusionAt(txs, 0.5)).toEqual({ tp: 1, fp: 1, fn: 1, tn: 1 });
  });

  it('limiar 0 bloqueia tudo; limiar 1 não bloqueia nada', () => {
    expect(confusionAt(TRANSACTIONS, 0)).toEqual({ tp: FRAUD_COUNT, fp: 1000 - FRAUD_COUNT, fn: 0, tn: 0 });
    expect(confusionAt(TRANSACTIONS, 1)).toEqual({ tp: 0, fp: 0, fn: FRAUD_COUNT, tn: 1000 - FRAUD_COUNT });
  });
});

describe('accuracy, precision, recall', () => {
  it('"nunca é fraude" tem acurácia alta e recall zero', () => {
    const c = confusionAt(TRANSACTIONS, 1);
    expect(accuracy(c)).toBeCloseTo(0.981, 10);
    expect(recall(c)).toBe(0);
  });

  it('calcula as frações', () => {
    const c = { tp: 14, fp: 12, fn: 5, tn: 969 };
    expect(accuracy(c)).toBeCloseTo(0.983, 10);
    expect(precision(c)).toBeCloseTo(14 / 26, 12);
    expect(recall(c)).toBeCloseTo(14 / 19, 12);
  });

  it('sem nada bloqueado, a precisão é 0 (sem dividir por zero)', () => {
    expect(precision({ tp: 0, fp: 0, fn: 3, tn: 7 })).toBe(0);
  });

  it('sem nenhuma fraude, o recall é 0; sem transações, a acurácia é 0', () => {
    expect(recall({ tp: 0, fp: 2, fn: 0, tn: 8 })).toBe(0);
    expect(accuracy({ tp: 0, fp: 0, fn: 0, tn: 0 })).toBe(0);
  });
});

describe('cost', () => {
  it('soma fraudes que passaram e bloqueios à toa', () => {
    expect(cost({ tp: 3, fp: 4, fn: 2, tn: 90 }, 1000, 60)).toBe(2240);
    expect(cost({ tp: 0, fp: 0, fn: 0, tn: 0 }, 1000, 60)).toBe(0);
  });
});

describe('meanFraudAmount', () => {
  it('média do valor das fraudes, em reais', () => {
    expect(meanFraudAmount([tx(true, 0.9, 100.4), tx(true, 0.9, 200.2), tx(false, 0.1, 5000)])).toBe(150);
  });

  it('sem fraudes, 0', () => {
    expect(meanFraudAmount([])).toBe(0);
    expect(meanFraudAmount([tx(false, 0.2)])).toBe(0);
  });
});

describe('sweep e cheapest', () => {
  it('varre de 0 a 1 com os limiares i/steps', () => {
    const rows = sweep(TRANSACTIONS, 981, 60);
    expect(rows).toHaveLength(101);
    expect(rows[0]?.threshold).toBe(0);
    expect(rows[45]?.threshold).toBe(0.45);
    expect(rows[100]?.threshold).toBe(1);
    expect(rows[100]?.precision).toBe(0);
    expect(rows[0]?.recall).toBe(1);
  });

  it('recall nunca sobe quando o limiar sobe', () => {
    for (let i = 1; i < SWEEP.length; i++) expect(SWEEP[i]?.recall ?? 0).toBeLessThanOrEqual(SWEEP[i - 1]?.recall ?? 0);
  });

  it('cheapest pega o primeiro mínimo; lista vazia dá null', () => {
    const rows = sweep([tx(true, 0.8), tx(false, 0.2)], 100, 10, 10);
    const best = cheapest(rows);
    expect(best?.cost).toBe(0);
    expect(best?.threshold).toBe(0.3);
    expect(cheapest([])).toBeNull();
  });
});

describe('scoreHistogram', () => {
  it('separa honestas e fraudes por faixa de nota', () => {
    const h = scoreHistogram([tx(false, 0.05), tx(false, 0.999), tx(true, 0.5), tx(true, 0.55)], 10);
    expect(h.legit).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(h.fraud).toEqual([0, 0, 0, 0, 0, 2, 0, 0, 0, 0]);
  });

  it('soma o total de transações', () => {
    const h = scoreHistogram(TRANSACTIONS, 20);
    expect(h.legit.reduce((s, v) => s + v, 0)).toBe(1000 - FRAUD_COUNT);
    expect(h.fraud.reduce((s, v) => s + v, 0)).toBe(FRAUD_COUNT);
  });

  it('zero faixas dá listas vazias', () => {
    expect(scoreHistogram(TRANSACTIONS, 0)).toEqual({ legit: [], fraud: [] });
  });
});
