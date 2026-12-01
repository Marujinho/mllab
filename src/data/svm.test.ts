import { describe, expect, it } from 'vitest';
import { PY_REVIEWS, PY_SCHEDULED } from '../lessons/py/l16';
import {
  C_STEPS,
  GAMMAS,
  HARD_C,
  KERNEL_C,
  OUTLIER,
  REVIEWS,
  SCHEDULED,
  accuracy,
  clipLine,
  contour,
  decision,
  fitScaler,
  fmtC,
  fmtMin,
  fmtRating,
  levelLine,
  linearKernel,
  manualLine,
  marginMinutes,
  marginWidth,
  rbfKernel,
  scale,
  slopeForm,
  supportIdx,
  svmSlack,
  toXY,
  trainSvm,
  type Review,
} from './svm';

const rev = (delay: number, rating: number, positive: boolean): Review => ({ delay, rating, positive });
const WITH_OUTLIER = [...REVIEWS, OUTLIER];
const finite = (v: number) => Number.isFinite(v);

describe('dados', () => {
  it('30 avaliações meio a meio, mais a fora da curva e 36 agendadas', () => {
    expect(REVIEWS).toHaveLength(30);
    expect(REVIEWS.filter((p) => p.positive)).toHaveLength(15);
    expect(OUTLIER).toEqual({ delay: 25, rating: 4, positive: true });
    expect(SCHEDULED).toHaveLength(36);
    expect(SCHEDULED.filter((p) => p.positive)).toHaveLength(18);
  });

  it('o Python da aula tem exatamente os mesmos números', () => {
    const col = (src: string, name: string) => {
      const m = src.match(new RegExp(`"${name}": \\[([^\\]]*)\\]`));
      return (m?.[1] ?? '').split(',').map((v) => Number(v.trim()));
    };
    expect(col(PY_REVIEWS, 'atraso_min')).toEqual(REVIEWS.map((p) => p.delay));
    expect(col(PY_REVIEWS, 'nota_entregador')).toEqual(REVIEWS.map((p) => p.rating));
    expect(col(PY_REVIEWS, 'positiva')).toEqual(REVIEWS.map((p) => (p.positive ? 1 : 0)));
    expect(col(PY_SCHEDULED, 'diferenca_min')).toEqual(SCHEDULED.map((p) => p.delay));
    expect(col(PY_SCHEDULED, 'nota_entregador')).toEqual(SCHEDULED.map((p) => p.rating));
    expect(col(PY_SCHEDULED, 'positiva')).toEqual(SCHEDULED.map((p) => (p.positive ? 1 : 0)));
    expect(PY_REVIEWS).toContain(`"atraso_min": ${OUTLIER.delay}, "nota_entregador": ${OUTLIER.rating}`);
  });
});

describe('padronização', () => {
  it('média 0 e desvio 1 por coluna', () => {
    const s = fitScaler([
      [0, 10],
      [10, 10],
    ]);
    expect(s.mean).toEqual([5, 10]);
    expect(s.std).toEqual([5, 1]); // coluna constante: desvio 1, sem dividir por zero
    expect(scale(s, [10, 10])).toEqual([1, 0]);
  });

  it('lista vazia não gera NaN', () => {
    expect(fitScaler([])).toEqual({ mean: [], std: [] });
  });
});

describe('treino (SMO)', () => {
  it('separa dados separáveis sem erro, igual ao SVC do scikit-learn', () => {
    const m = trainSvm(REVIEWS, HARD_C);
    expect(accuracy(m, REVIEWS)).toBe(1);
    // SVC(kernel="linear", C=1000) nos mesmos dados padronizados: coef [-2.217, 2.216], intercept 0.404
    expect(m.w?.[0]).toBeCloseTo(-2.217, 2);
    expect(m.w?.[1]).toBeCloseTo(2.216, 2);
    expect(m.b).toBeCloseTo(0.404, 2);
    expect(supportIdx(m)).toEqual([3, 25, 28]);
    expect(marginWidth(m)).toBeCloseTo(0.638, 3);
  });

  it('vetores de suporte ficam na margem (y·f = 1); os outros, fora dela', () => {
    const m = trainSvm(REVIEWS, HARD_C);
    const sv = new Set(supportIdx(m));
    REVIEWS.forEach((p, i) => {
      const yf = (p.positive ? 1 : -1) * decision(m, [p.delay, p.rating]);
      if (sv.has(i)) expect(yf).toBeCloseTo(1, 3);
      else expect(yf).toBeGreaterThan(1 - 1e-6);
    });
  });

  it('sem margem dura, todo ponto com α = C está dentro da faixa ou do lado errado', () => {
    const m = trainSvm(WITH_OUTLIER, 1);
    WITH_OUTLIER.forEach((p, i) => {
      const yf = (p.positive ? 1 : -1) * decision(m, [p.delay, p.rating]);
      const a = m.alpha[i] ?? 0;
      if (a > m.C - 1e-6) expect(yf).toBeLessThanOrEqual(1 + 1e-3);
      else if (a < 1e-9) expect(yf).toBeGreaterThanOrEqual(1 - 1e-3);
      else expect(yf).toBeCloseTo(1, 3);
    });
    // Σ αi·yi = 0, a restrição do dual
    expect(m.alpha.reduce((s, a, i) => s + a * (m.y[i] ?? 0), 0)).toBeCloseTo(0, 6);
  });

  it('tirar um ponto que não é vetor de suporte não muda a reta; tirar um vetor de suporte muda', () => {
    const m = trainSvm(REVIEWS, HARD_C);
    // Mesma régua (scaler) para os três modelos.
    const far = trainSvm(REVIEWS.filter((_, i) => i !== 0), HARD_C, linearKernel, m.scaler);
    const near = trainSvm(REVIEWS.filter((_, i) => i !== 3), HARD_C, linearKernel, m.scaler);
    const f = slopeForm(levelLine(m, 0) ?? { a: 0, c: 1, d: 0 });
    const ff = slopeForm(levelLine(far, 0) ?? { a: 0, c: 1, d: 0 });
    const fn = slopeForm(levelLine(near, 0) ?? { a: 0, c: 1, d: 0 });
    expect(ff?.slope).toBeCloseTo(f?.slope ?? 0, 6);
    expect(ff?.height).toBeCloseTo(f?.height ?? 0, 6);
    expect(Math.abs((fn?.slope ?? 0) - (f?.slope ?? 0))).toBeGreaterThan(0.005);
  });

  it('C maior → margem menor (nunca maior), com a avaliação fora da curva', () => {
    const widths = C_STEPS.map((C) => marginWidth(trainSvm(WITH_OUTLIER, C)) ?? NaN);
    widths.forEach((w) => expect(finite(w)).toBe(true));
    for (let i = 1; i < widths.length; i++) expect(widths[i] ?? 0).toBeLessThanOrEqual((widths[i - 1] ?? 0) + 1e-6);
    expect(widths[0] ?? 0).toBeGreaterThan(10 * (widths[widths.length - 1] ?? 1));
  });

  it('C pequeno ignora a avaliação fora da curva; C enorme se torce para acertá-la', () => {
    const soft = trainSvm(WITH_OUTLIER, 1);
    const hard = trainSvm(WITH_OUTLIER, HARD_C);
    expect(decision(soft, [OUTLIER.delay, OUTLIER.rating])).toBeLessThan(0);
    expect(decision(hard, [OUTLIER.delay, OUTLIER.rating])).toBeGreaterThan(0);
    expect(accuracy(hard, WITH_OUTLIER)).toBe(1);
    expect(accuracy(soft, WITH_OUTLIER)).toBeCloseTo(30 / 31);
  });

  it('é determinístico', () => {
    expect(trainSvm(WITH_OUTLIER, 3).alpha).toEqual(trainSvm(WITH_OUTLIER, 3).alpha);
  });

  it('sem NaN nem Infinity em casos de borda', () => {
    const empty = trainSvm([], 1);
    expect(empty.b).toBe(0);
    expect(marginWidth(empty)).toBeNull();
    expect(accuracy(empty, [])).toBe(0);
    const oneClass = trainSvm([rev(1, 4, true), rev(2, 5, true)], 1);
    expect(finite(oneClass.b)).toBe(true);
    expect(finite(decision(oneClass, [3, 3]))).toBe(true);
    expect(marginWidth(oneClass)).toBeNull();
    expect(marginMinutes(oneClass)).toBeNull();
    const dupes = trainSvm([rev(5, 4, true), rev(5, 4, false), rev(10, 3, false), rev(0, 5, true)], 10);
    expect(dupes.alpha.every(finite)).toBe(true);
    expect(finite(dupes.b)).toBe(true);
    const constant = trainSvm([rev(5, 4, true), rev(5, 4, false)], 1);
    expect(finite(decision(constant, [5, 4]))).toBe(true);
    C_STEPS.forEach((C) => {
      const m = trainSvm(WITH_OUTLIER, C);
      expect(m.alpha.every(finite)).toBe(true);
      expect(finite(m.b)).toBe(true);
    });
  });
});

describe('kernel', () => {
  it('RBF: 1 para pontos iguais, cai com a distância', () => {
    const k = rbfKernel(1);
    expect(k([1, 2], [1, 2])).toBe(1);
    expect(k([0, 0], [1, 0])).toBeCloseTo(Math.exp(-1));
    expect(k([0, 0], [10, 10])).toBeLessThan(1e-40);
    expect(linearKernel([1, 2], [3, 4])).toBe(11);
  });

  it('agendados: a reta erra, o RBF acerta todos', () => {
    const lin = trainSvm(SCHEDULED, KERNEL_C);
    expect(accuracy(lin, SCHEDULED)).toBeLessThan(0.95);
    const rbf = trainSvm(SCHEDULED, KERNEL_C, rbfKernel(1));
    expect(rbf.w).toBeNull();
    expect(accuracy(rbf, SCHEDULED)).toBe(1);
    // chegou na hora com entregador bem avaliado: positiva; 20 min antes: negativa
    expect(decision(rbf, [0, 4.5])).toBeGreaterThan(0);
    expect(decision(rbf, [-20, 4.5])).toBeLessThan(0);
    expect(decision(rbf, [25, 4.5])).toBeLessThan(0);
  });

  it('gamma alto decora: quase todo ponto vira vetor de suporte', () => {
    const [lo = 0, mid = 0, hi = 0] = GAMMAS.map((g) => supportIdx(trainSvm(SCHEDULED, KERNEL_C, rbfKernel(g))).length);
    expect(lo).toBeLessThan(hi);
    expect(mid).toBeLessThan(hi);
    expect(hi).toBeGreaterThanOrEqual(30);
  });
});

describe('geometria', () => {
  it('folga da reta desenhada: positiva se separa, negativa se erra', () => {
    const hard = trainSvm(REVIEWS, HARD_C);
    const best = slopeForm(levelLine(hard, 0) ?? { a: 0, c: 1, d: 0 });
    expect(best?.slope).toBeCloseTo(0.0529, 3);
    const m = manualLine(REVIEWS, best?.slope ?? 0, best?.height ?? 0);
    expect(m.errors).toBe(0);
    expect(m.slack).toBeCloseTo(svmSlack(hard), 6);
    expect(m.slack).toBeCloseTo((marginWidth(hard) ?? 0) / 2, 6);
    // Outra reta que também separa, com folga menor.
    const other = manualLine(REVIEWS, 0.04, 3.25);
    expect(other.errors).toBe(0);
    expect(other.slack).toBeGreaterThan(0);
    expect(other.slack).toBeLessThan(m.slack);
    // Uma reta ruim erra e tem folga negativa.
    const bad = manualLine(REVIEWS, 0, 4.5);
    expect(bad.errors).toBeGreaterThan(0);
    expect(bad.slack).toBeLessThan(0);
    expect(manualLine([], 0, 4).slack).toBe(0);
    // A faixa desenhada: subir a reta em slack·norm de nota encosta na avaliação mais perto.
    const near = REVIEWS[m.nearest];
    const edge = manualLine(REVIEWS, best?.slope ?? 0, (best?.height ?? 0) + (near?.positive ? 1 : -1) * m.slack * m.norm);
    expect(Math.abs(edge.dist[m.nearest] ?? 1)).toBeLessThan(1e-9);
  });

  it('faixa em minutos e as retas f = −1, 0, 1 paralelas', () => {
    const hard = trainSvm(REVIEWS, HARD_C);
    expect(marginMinutes(hard)).toBeCloseTo(9.89, 1);
    const ls = [-1, 0, 1].map((k) => slopeForm(levelLine(hard, k) ?? { a: 0, c: 1, d: 0 }));
    expect(ls[0]?.slope).toBeCloseTo(ls[2]?.slope ?? 0, 9);
    expect((ls[2]?.height ?? 0) - (ls[1]?.height ?? 0)).toBeCloseTo((ls[1]?.height ?? 0) - (ls[0]?.height ?? 0), 9);
    expect(levelLine(trainSvm(SCHEDULED, 1, rbfKernel(1)), 0)).toBeNull();
    expect(slopeForm({ a: 1, c: 0, d: 5 })).toBeNull();
  });

  it('clipLine recorta a reta no quadro', () => {
    expect(clipLine({ a: 0, c: 1, d: 2 }, [0, 10], [0, 4])).toEqual([0, 2, 10, 2]);
    expect(clipLine({ a: 1, c: 0, d: 3 }, [0, 10], [0, 4])).toEqual([3, 0, 3, 4]);
    expect(clipLine({ a: 0, c: 1, d: 9 }, [0, 10], [0, 4])).toBeNull();
    const diag = clipLine({ a: -1, c: 1, d: 0 }, [0, 4], [0, 4]); // y = x, passa pelos cantos
    expect(diag).toEqual([0, 0, 4, 4]);
  });

  it('contour acha a fronteira de um círculo', () => {
    const segs = contour((x, y) => 1 - x * x - y * y, [-2, 2], [-2, 2], 40, 40);
    expect(segs.length).toBeGreaterThan(20);
    for (const [x1, y1, x2, y2] of segs) {
      expect(Math.hypot(x1, y1)).toBeCloseTo(1, 1);
      expect(Math.hypot(x2, y2)).toBeCloseTo(1, 1);
    }
    expect(contour(() => 1, [0, 1], [0, 1])).toEqual([]);
    expect(contour(() => NaN, [0, 1], [0, 1])).toEqual([]);
  });

  it('toXY e textos', () => {
    expect(toXY([rev(3, 4.5, true), rev(9, 3, false)])).toEqual({ X: [[3, 4.5], [9, 3]], y: [1, -1] });
    expect(fmtC(0.03)).toBe('0,03');
    expect(fmtMin(9.89)).toBe('9,9 min');
    expect(fmtRating(4)).toBe('4,0');
  });
});
