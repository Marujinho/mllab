import { describe, expect, it } from 'vitest';
import { PY_GYM } from '../lessons/py/l13';
import { parkMiller } from './rng';
import {
  FOREST_MAX_FEATURES,
  FOREST_SEED,
  FULL_DEPTH,
  GYM_FEATURES,
  GYM_N,
  GYM_SEED,
  GYM_TEST,
  GYM_TRAIN,
  GYM_TRAIN_SIZE,
  MEMBERS,
  X_TEST,
  X_TRAIN,
  Y_TEST,
  Y_TRAIN,
  accuracyOf,
  bestCut,
  bootstrap,
  countLeaves,
  countVotes,
  featureImportance,
  fitForest,
  fitTree,
  forestCurve,
  generateMembers,
  giniOf,
  gymRule,
  majorityVote,
  outOfBag,
  pickFeatures,
  predictTree,
  singleTree,
  sse,
  treeDepth,
  treeText,
  treeVote,
  withoutBlock,
  type TreeNode,
} from './forest';

const FOREST = fitForest(X_TRAIN, Y_TRAIN, 60, { seed: FOREST_SEED, maxFeatures: FOREST_MAX_FEATURES, maxDepth: FULL_DEPTH });
const leaf = (n: number, value: number): TreeNode => ({ kind: 'leaf', n, value });

describe('clientes da academia', () => {
  it('200 clientes: 150 de treino e 50 de teste, sempre os mesmos', () => {
    expect(MEMBERS).toHaveLength(GYM_N);
    expect(GYM_TRAIN).toHaveLength(GYM_TRAIN_SIZE);
    expect(GYM_TEST).toHaveLength(50);
    expect(generateMembers()).toEqual(MEMBERS);
    // As mesmas linhas que o Python da aula imprime (df.iloc[0] e df.iloc[199]).
    expect(MEMBERS[0]).toEqual({ visits: 7, months: 1, fee: 159, classes: 8, age: 37, churn: 0 });
    expect(MEMBERS[199]).toEqual({ visits: 3, months: 14, fee: 129, classes: 8, age: 38, churn: 1 });
    expect(Y_TRAIN.reduce((a, b) => a + b, 0)).toBe(62);
    expect(Y_TEST.reduce((a, b) => a + b, 0)).toBe(23);
  });

  it('valores dentro das faixas dos controles do laboratório', () => {
    for (const m of MEMBERS) {
      for (const f of GYM_FEATURES) {
        expect(m[f.key]).toBeGreaterThanOrEqual(f.min);
        expect(m[f.key]).toBeLessThanOrEqual(f.key === 'months' ? 36 : f.max);
        expect(Number.isInteger(m[f.key])).toBe(true);
      }
    }
  });

  it('o Python da aula usa o mesmo gerador, a mesma semente e o mesmo corte treino/teste', () => {
    expect(PY_GYM).toContain(`def gerar_clientes(n=${GYM_N}, semente=${GYM_SEED}):`);
    expect(PY_GYM).toContain(`df.iloc[:${GYM_TRAIN_SIZE}]`);
    expect(PY_GYM).toContain('risco = 1.1 - 0.09 * visitas + 0.005 * (mensalidade - 99) - 0.05 * aulas');
    for (const f of GYM_FEATURES) expect(PY_GYM).toContain(`"${f.py}"`);
  });
});

describe('peças da árvore', () => {
  it('sse: erro quadrático em torno da média, nunca negativo', () => {
    expect(sse(0, 0, 0)).toBe(0);
    expect(sse(6, 14, 3)).toBeCloseTo(2); // 1, 2, 3
    expect(sse(3, 3, 3)).toBe(0);
  });

  it('giniOf é 2p(1 − p): 0 puro ou vazio, 0,5 no meio a meio', () => {
    expect(giniOf([])).toBe(0);
    expect(giniOf([1, 1])).toBe(0);
    expect(giniOf([1, 0])).toBe(0.5);
    expect(giniOf([1, 1, 0, 0, 0])).toBeCloseTo(0.48);
  });

  it('pickFeatures: k índices distintos, ordenados, determinísticos', () => {
    const a = pickFeatures(5, 2, parkMiller(7));
    expect(a).toEqual(pickFeatures(5, 2, parkMiller(7)));
    expect(new Set(a).size).toBe(2);
    expect([...a].sort((x, y) => x - y)).toEqual(a);
    expect(pickFeatures(3, 9, parkMiller(1))).toEqual([0, 1, 2]);
    expect(pickFeatures(3, 0, parkMiller(1))).toEqual([]);
  });

  it('bestCut acha o corte que separa e devolve null sem corte possível', () => {
    const X = [[1, 5], [2, 5], [3, 5], [4, 5]];
    expect(bestCut(X, [0, 0, 1, 1], [0, 1, 2, 3], [0, 1])).toEqual({ feature: 0, threshold: 2.5, sse: 0 });
    expect(bestCut(X, [0, 0, 1, 1], [0, 1, 2, 3], [1])).toBeNull();
    expect(bestCut(X, [0, 1], [0], [0])).toBeNull();
    expect(bestCut([], [], [], [0])).toBeNull();
  });

  it('fitTree classifica e faz regressão com o mesmo código', () => {
    const X = [[1], [2], [3], [4]];
    const cls = fitTree(X, [0, 0, 1, 1], [0, 1, 2, 3], { maxDepth: 3 });
    expect(predictTree(cls, [1.5])).toBe(0);
    expect(predictTree(cls, [3.5])).toBe(1);
    const reg = fitTree(X, [100, 120, 300, 340], [0, 1, 2, 3], { maxDepth: 1 });
    expect(predictTree(reg, [0])).toBe(110);
    expect(predictTree(reg, [9])).toBe(320);
    expect(countLeaves(reg)).toBe(2);
    expect(treeDepth(reg)).toBe(1);
  });

  it('não divide grupo puro, vazio, de 1 linha ou com profundidade 0', () => {
    expect(fitTree([[1], [2]], [1, 1], [0, 1], { maxDepth: 5 })).toEqual(leaf(2, 1));
    expect(fitTree([[1]], [0], [], { maxDepth: 5 })).toEqual(leaf(0, 0));
    expect(fitTree([[1]], [7], [0], { maxDepth: 5 })).toEqual(leaf(1, 7));
    expect(fitTree([[1], [2]], [0, 1], [0, 1], { maxDepth: 0 })).toEqual(leaf(2, 0.5));
  });

  it('linhas repetidas (sacola) contam em dobro', () => {
    const t = fitTree([[1], [2]], [0, 1], [0, 0, 0, 1], { maxDepth: 0 });
    expect(t).toEqual(leaf(4, 0.25));
  });

  it('treeText no formato do export_text', () => {
    const t = fitTree([[1], [2]], [0, 1], [0, 1], { maxDepth: 1 });
    expect(treeText(t, (f, c, above) => `x${f} ${above ? '>' : '≤'} ${c}`, (l) => String(l.value))).toEqual([
      '├── x0 ≤ 1.5',
      '│   └── 0',
      '├── x0 > 1.5',
      '│   └── 1',
    ]);
    expect(gymRule(0, 8.5, true)).toBe('visitas no mês > 8,5');
    expect(gymRule(2, 144, false)).toBe('mensalidade ≤ R$ 144');
    expect(gymRule(9, 1, true)).toBe('');
  });
});

describe('floresta', () => {
  it('bootstrap é determinístico, com reposição, e deixa ~1/3 de fora', () => {
    const a = bootstrap(GYM_TRAIN_SIZE, parkMiller(FOREST_SEED + 1));
    expect(a).toEqual(bootstrap(GYM_TRAIN_SIZE, parkMiller(FOREST_SEED + 1)));
    expect(a).not.toEqual(bootstrap(GYM_TRAIN_SIZE, parkMiller(FOREST_SEED + 2)));
    expect(a).toHaveLength(GYM_TRAIN_SIZE);
    expect(a.every((i) => Number.isInteger(i) && i >= 0 && i < GYM_TRAIN_SIZE)).toBe(true);
    // Mesmo número que o Python da aula imprime para a árvore 1: 99 clientes diferentes.
    expect(new Set(a).size).toBe(99);
    expect(outOfBag(a, GYM_TRAIN_SIZE)).toBeCloseTo(51 / 150);
    expect(FOREST.samples[0]).toEqual(a);
    expect(outOfBag([], 0)).toBe(0);
    expect(bootstrap(0, parkMiller(1))).toEqual([]);
  });

  it('a raiz da árvore 1 só olha as features sorteadas (as mesmas do Python)', () => {
    const g = parkMiller(FOREST_SEED + 1);
    bootstrap(GYM_TRAIN_SIZE, g);
    const feats = pickFeatures(GYM_FEATURES.length, FOREST_MAX_FEATURES, g);
    expect(feats).toEqual([0, 2]); // visitas e mensalidade
    const root = FOREST.trees[0];
    expect(root?.kind === 'node' && feats.includes(root.feature)).toBe(true);
  });

  it('votação: maioria decide, empate dá 0', () => {
    expect(majorityVote(3, 5)).toBe(1);
    expect(majorityVote(2, 4)).toBe(0);
    expect(majorityVote(0, 0)).toBe(0);
    expect(treeVote(leaf(2, 0.5), [])).toBe(0);
    expect(treeVote(leaf(3, 2 / 3), [])).toBe(1);
    const x = X_TEST[0] ?? [];
    expect(countVotes(FOREST.trees, x, 0)).toBe(0);
    expect(countVotes(FOREST.trees, x)).toBe(7);
    expect(countVotes(FOREST.trees, x, 1)).toBe(treeVote(FOREST.trees[0] ?? leaf(0, 0), x));
  });

  it('floresta ≥ árvore única no teste', () => {
    const tree = singleTree();
    const treeAcc = accuracyOf((x) => treeVote(tree, x), X_TEST, Y_TEST);
    const curve = forestCurve(FOREST.trees, X_TEST, Y_TEST);
    expect(curve).toHaveLength(60);
    expect(Math.round(treeAcc * 100)).toBe(70);
    expect(curve.map((a) => Math.round(a * 100)).filter((_, i) => [0, 9, 19, 59].includes(i))).toEqual([70, 84, 88, 86]);
    expect(curve.slice(9).every((a) => a >= treeAcc)).toBe(true);
    // A curva acumulada é igual a votar com as k primeiras árvores.
    const k = 25;
    const direct = accuracyOf((x) => majorityVote(countVotes(FOREST.trees, x, k), k), X_TEST, Y_TEST);
    expect(curve[k - 1]).toBe(direct);
    expect(forestCurve(FOREST.trees, [], [])[0]).toBeNaN();
  });

  it('árvore única sem limite decora o treino', () => {
    const tree = singleTree();
    expect(accuracyOf((x) => treeVote(tree, x), X_TRAIN, Y_TRAIN)).toBe(1);
  });

  it('outros 135 clientes mudam a raiz e o acerto da árvore', () => {
    const roots = new Set<string>();
    const accs = new Set<number>();
    for (let b = 0; b < 10; b++) {
      const rows = withoutBlock(b);
      expect(rows).toHaveLength(135);
      const t = singleTree(rows);
      if (t.kind === 'node') roots.add(gymRule(t.feature, t.threshold, true));
      accs.add(accuracyOf((x) => treeVote(t, x), X_TEST, Y_TEST));
    }
    expect(roots.size).toBeGreaterThan(1);
    expect(accs.size).toBeGreaterThan(3);
  });

  it('importância das features soma 1; visitas é a maior', () => {
    const imp = featureImportance(FOREST.trees, GYM_FEATURES.length);
    expect(imp.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(imp.every((v) => v >= 0 && Number.isFinite(v))).toBe(true);
    expect(imp.indexOf(Math.max(...imp))).toBe(0);
  });

  it('importância sem nenhum corte é tudo 0, sem NaN', () => {
    expect(featureImportance([leaf(3, 1)], 3)).toEqual([0, 0, 0]);
    expect(featureImportance([], 2)).toEqual([0, 0]);
  });

  it('accuracyOf de lista vazia é NaN', () => {
    expect(accuracyOf(() => 1, [], [])).toBeNaN();
  });
});
