import { describe, expect, it } from 'vitest';
import { PY_CUSTOMERS } from '../lessons/py/l7';
import {
  CUSTOMERS,
  FEATURES,
  TEST,
  TRAIN,
  TRAIN_SIZE,
  accuracy,
  bestSplit,
  brl,
  buildTree,
  candidateCuts,
  depth,
  depthCurve,
  explain,
  featureInfo,
  gini,
  leaves,
  majority,
  predict,
  rule,
  scoreSplit,
  treeLines,
  type Customer,
} from './credit';

const cust = (income: number, debt: number, late: number, age: number, paid: boolean): Customer => ({
  income,
  debt,
  late,
  age,
  paid,
});

describe('dados dos clientes', () => {
  it('36 clientes: 26 de treino e 10 de teste', () => {
    expect(CUSTOMERS).toHaveLength(36);
    expect(TRAIN).toHaveLength(TRAIN_SIZE);
    expect(TEST).toHaveLength(10);
    expect(TRAIN.concat(TEST)).toEqual(CUSTOMERS);
  });

  it('o Python da aula tem exatamente os mesmos números', () => {
    const col = (name: string) => {
      const m = PY_CUSTOMERS.match(new RegExp(`"${name}": \\[([^\\]]*)\\]`));
      return (m?.[1] ?? '').split(',').map((v) => Number(v.trim()));
    };
    expect(col('renda_mensal')).toEqual(CUSTOMERS.map((c) => c.income));
    expect(col('comprometimento')).toEqual(CUSTOMERS.map((c) => c.debt));
    expect(col('atrasos')).toEqual(CUSTOMERS.map((c) => c.late));
    expect(col('idade')).toEqual(CUSTOMERS.map((c) => c.age));
    expect(col('pagou_em_dia')).toEqual(CUSTOMERS.map((c) => (c.paid ? 1 : 0)));
    expect(PY_CUSTOMERS).toContain(`df.iloc[:${TRAIN_SIZE}]`);
  });
});

describe('gini', () => {
  it('0 para grupo puro ou vazio, 0,5 no meio a meio', () => {
    expect(gini([])).toBe(0);
    expect(gini([true, true, true])).toBe(0);
    expect(gini([false, false])).toBe(0);
    expect(gini([true, false])).toBe(0.5);
    expect(gini([true, true, false, false, false])).toBeCloseTo(0.48);
  });
});

describe('cortes', () => {
  it('candidateCuts: meio entre valores distintos vizinhos', () => {
    expect(candidateCuts([3, 1, 2, 2])).toEqual([1.5, 2.5]);
    expect(candidateCuts([5, 5, 5])).toEqual([]);
    expect(candidateCuts([])).toEqual([]);
  });

  it('majority: empate nega', () => {
    expect(majority(3, 5)).toBe(true);
    expect(majority(2, 4)).toBe(false);
    expect(majority(0, 0)).toBe(false);
  });

  it('scoreSplit conta cada lado, o Gini ponderado e os acertos', () => {
    const rows = [cust(1000, 50, 3, 30, false), cust(2000, 50, 2, 30, false), cust(5000, 10, 0, 30, true), cust(6000, 10, 0, 30, false)];
    const s = scoreSplit(rows, 'income', 3500);
    expect(s.left).toEqual({ n: 2, yes: 0, gini: 0 });
    expect(s.right).toEqual({ n: 2, yes: 1, gini: 0.5 });
    expect(s.weighted).toBe(0.25);
    expect(s.correct).toBe(3); // à direita, empate: nega, acerta 1
    expect(scoreSplit([], 'income', 1).weighted).toBe(0);
  });

  it('bestSplit acha o corte que separa perfeitamente', () => {
    const rows = [cust(1000, 10, 0, 20, true), cust(1000, 10, 1, 60, true), cust(1000, 10, 3, 25, false), cust(1000, 10, 4, 50, false)];
    const b = bestSplit(rows);
    expect(b?.feature).toBe('late');
    expect(b?.threshold).toBe(2);
    expect(b?.weighted).toBe(0);
  });

  it('bestSplit em empate fica com a primeira feature e o menor corte', () => {
    const rows = [cust(1000, 10, 0, 20, true), cust(2000, 20, 1, 30, false)];
    const b = bestSplit(rows);
    expect(b?.feature).toBe('income');
    expect(b?.threshold).toBe(1500);
  });

  it('bestSplit devolve null sem corte possível', () => {
    expect(bestSplit([])).toBeNull();
    expect(bestSplit([cust(1, 1, 1, 1, true), cust(1, 1, 1, 1, false)])).toBeNull();
  });

  it('a raiz dos dados da aula é "atrasos > 1,5"', () => {
    const b = bestSplit(TRAIN);
    expect(b?.feature).toBe('late');
    expect(b?.threshold).toBe(1.5);
    expect(b?.weighted).toBeCloseTo(0.391, 3);
  });
});

describe('árvore', () => {
  it('profundidade 0 é uma folha com a maioria', () => {
    const t = buildTree(TRAIN, 0);
    expect(t).toEqual({ kind: 'leaf', n: 26, yes: 16 });
    expect(depth(t)).toBe(0);
    expect(leaves(t)).toBe(1);
    expect(accuracy(t, TRAIN)).toBeCloseTo(16 / 26);
  });

  it('grupo de uma classe só não é dividido', () => {
    const t = buildTree([cust(1, 1, 0, 1, true), cust(2, 2, 0, 2, true)], 5);
    expect(t.kind).toBe('leaf');
    expect(buildTree([], 3)).toEqual({ kind: 'leaf', n: 0, yes: 0 });
  });

  it('sem limite, decora o treino (100%)', () => {
    const t = buildTree(TRAIN, 20);
    expect(accuracy(t, TRAIN)).toBe(1);
    expect(depth(t)).toBeLessThanOrEqual(20);
  });

  it('depthCurve: teste melhor em 2 e cai depois (overfitting), igual ao scikit-learn', () => {
    const c = depthCurve(6);
    expect(c.map((p) => Math.round(p.train * 100))).toEqual([62, 73, 85, 96, 96, 100, 100]);
    expect(c.map((p) => Math.round(p.test * 100))).toEqual([40, 70, 90, 60, 60, 60, 60]);
    expect(depthCurve(0)).toHaveLength(1);
  });

  it('a árvore de profundidade 2 é a mesma do export_text', () => {
    expect(treeLines(buildTree(TRAIN, 2))).toEqual([
      '├── atrasos ≤ 1,5',
      '│   ├── comprometimento ≤ 36%',
      '│   │   └── aprova (13 de 15 pagaram)',
      '│   ├── comprometimento > 36%',
      '│   │   └── nega (2 de 6 pagaram)',
      '├── atrasos > 1,5',
      '│   ├── renda ≤ R$ 8.050',
      '│   │   └── nega (0 de 4 pagaram)',
      '│   ├── renda > R$ 8.050',
      '│   │   └── aprova (1 de 1 pagaram)',
    ]);
    expect(treeLines({ kind: 'leaf', n: 2, yes: 1 })).toEqual(['└── nega (1 de 2 pagaram)']);
  });

  it('explain mostra o caminho e o motivo', () => {
    const t = buildTree(TRAIN, 2);
    const e = explain(t, { income: 4500, debt: 45, late: 0, age: 31 });
    expect(e.approve).toBe(false);
    expect(e.steps.map((s) => rule(s.feature, s.threshold, s.above))).toEqual(['atrasos ≤ 1,5', 'comprometimento > 36%']);
    expect(e.leaf).toEqual({ kind: 'leaf', n: 6, yes: 2 });
    expect(predict(t, { income: 4500, debt: 20, late: 0, age: 31 })).toBe(true);
    expect(explain({ kind: 'leaf', n: 0, yes: 0 }, { income: 1, debt: 1, late: 1, age: 1 }).steps).toEqual([]);
  });

  it('accuracy de lista vazia é NaN', () => {
    expect(accuracy(buildTree(TRAIN, 1), [])).toBeNaN();
  });
});

describe('textos', () => {
  it('rule, brl e featureInfo', () => {
    expect(rule('income', 3050, true)).toBe('renda > R$ 3.050');
    expect(rule('debt', 40.5, false)).toBe('comprometimento ≤ 40,5%');
    expect(rule('age', 30, true)).toBe('idade > 30 anos');
    expect(brl(12000)).toBe('R$ 12.000');
    expect(featureInfo('late').py).toBe('atrasos');
    expect(FEATURES.map((f) => f.key)).toEqual(['income', 'debt', 'late', 'age']);
  });
});
