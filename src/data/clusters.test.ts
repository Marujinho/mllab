import { describe, expect, it } from 'vitest';
import { PY_SHOPPERS, START_IDX } from '../lessons/py/l18';
import {
  SHOPPERS,
  SHOP_X,
  SOURCE_PROFILE,
  START_SEEDS,
  assign,
  bestOf,
  brl,
  dist2,
  elbowCurve,
  elbowK,
  fitScaler,
  generateShoppers,
  inertia,
  inverse,
  kStep,
  kmeans,
  moveCenters,
  nameSegment,
  pickCenters,
  pickIndices,
  plusPlus,
  startState,
  stateInertia,
  summarize,
  transform,
  type KState,
  type Point,
} from './clusters';

const Z = transform(fitScaler(SHOP_X), SHOP_X);

/** Quantos clientes de cada grupo vieram do mesmo perfil de origem (1 = reencontrou os perfis). */
function agreement(labels: number[]): number {
  let hit = 0;
  for (let g = 0; g < 4; g++) {
    const counts = [0, 0, 0, 0];
    labels.forEach((l, i) => {
      if (l === g) counts[SOURCE_PROFILE[i] ?? 0]! += 1;
    });
    hit += Math.max(...counts);
  }
  return hit / labels.length;
}

describe('dados dos clientes', () => {
  it('60 clientes determinísticos, embaralhados, com pedidos ≥ 1 e ticket ≥ R$ 30', () => {
    expect(SHOPPERS).toHaveLength(60);
    expect(generateShoppers()).toEqual(generateShoppers());
    expect(SHOPPERS.slice(0, 3)).toEqual([
      { orders: 3, ticket: 97 },
      { orders: 4, ticket: 137 },
      { orders: 17, ticket: 436 },
    ]);
    expect(SHOPPERS.every((s) => s.orders >= 1 && s.ticket >= 30 && Number.isInteger(s.orders))).toBe(true);
    expect(SOURCE_PROFILE.slice(0, 15)).not.toEqual(Array(15).fill(SOURCE_PROFILE[0]));
  });

  it('o Python da aula tem exatamente os mesmos números', () => {
    const col = (name: string) => {
      const m = PY_SHOPPERS.match(new RegExp(`"${name}": \\[([^\\]]*)\\]`));
      return (m?.[1] ?? '').split(',').map((v) => Number(v.trim()));
    };
    expect(col('pedidos_ano')).toEqual(SHOPPERS.map((s) => s.orders));
    expect(col('ticket_medio')).toEqual(SHOPPERS.map((s) => s.ticket));
    expect(START_IDX).toEqual(pickIndices(60, 4, START_SEEDS[0] ?? 0));
  });
});

describe('escala', () => {
  it('padroniza com média 0 e desvio populacional 1, e volta', () => {
    const sc = fitScaler([[1, 10], [3, 30]]);
    expect(sc).toEqual({ mean: [2, 20], scale: [1, 10] });
    expect(transform(sc, [[1, 10], [3, 30]])).toEqual([[-1, -1], [1, 1]]);
    expect(inverse(sc, [[-1, -1]])).toEqual([[1, 10]]);
  });

  it('coluna constante não divide por zero', () => {
    const sc = fitScaler([[5, 1], [5, 2]]);
    expect(sc.scale[0]).toBe(1);
    expect(transform(sc, [[5, 1]])[0]?.every(Number.isFinite)).toBe(true);
    expect(fitScaler([])).toEqual({ mean: [], scale: [] });
  });
});

describe('atribuir e mover', () => {
  it('cada ponto vai para o centro mais perto; empate fica com o primeiro', () => {
    expect(assign([[0, 0], [9, 9], [6, 5]], [[0, 0], [10, 10]])).toEqual([0, 1, 1]);
    expect(assign([[5, 0]], [[0, 0], [10, 0]])).toEqual([0]);
    expect(dist2([0, 0], [3, 4])).toBe(25);
  });

  it('cada centro vai para a média do seu grupo', () => {
    expect(moveCenters([[0, 0], [2, 2], [10, 10]], [0, 0, 1], [[1, 5], [9, 9]])).toEqual([[1, 1], [10, 10]]);
  });

  it('grupo vazio não gera NaN: o centro fica onde está', () => {
    const c = moveCenters([[1, 2], [3, 4]], [0, 0], [[0, 0], [7, 8]]);
    expect(c).toEqual([[2, 3], [7, 8]]);
    expect(c.flat().every(Number.isFinite)).toBe(true);
    const r = kmeans([[0, 0], [0, 1]], [[0, 0], [100, 100]]);
    expect(r.centers.flat().every(Number.isFinite)).toBe(true);
    expect(Number.isFinite(r.inertia)).toBe(true);
    expect(r.centers[1]).toEqual([100, 100]);
  });

  it('inércia soma as distâncias² até o centro do grupo', () => {
    expect(inertia([[0, 0], [2, 0], [10, 0]], [[1, 0], [10, 0]], [0, 0, 1])).toBe(2);
    expect(inertia([], [[0, 0]], [])).toBe(0);
  });
});

describe('passo a passo do laboratório', () => {
  it('a inércia nunca sobe entre passos, para todo começo', () => {
    for (const seed of [...START_SEEDS, 1, 2, 3, 5, 8, 13]) {
      let st: KState = startState(pickCenters(Z, 4, seed));
      let prev = stateInertia(Z, st);
      for (let i = 0; i < 40 && !st.done; i++) {
        st = kStep(Z, st);
        const now = stateInertia(Z, st);
        expect(now).toBeLessThanOrEqual(prev + 1e-12);
        prev = now;
      }
      expect(st.done).toBe(true);
    }
  });

  it('alterna atribuir e mover; parado, não muda mais', () => {
    let st = startState([[0, 0], [10, 10]]);
    const X: Point[] = [[0, 1], [1, 0], [9, 10], [10, 9]];
    st = kStep(X, st);
    expect(st).toMatchObject({ next: 'move', moves: 1, labels: [0, 0, 1, 1], done: false });
    st = kStep(X, st);
    expect(st.next).toBe('assign');
    expect(st.centers).toEqual([[0.5, 0.5], [9.5, 9.5]]);
    st = kStep(X, st);
    expect(st.done).toBe(true);
    expect(kStep(X, st)).toBe(st);
  });

  it('o primeiro começo bate com o Python: 112,313 → … → 7,605, parando na 6ª atribuição', () => {
    let st = startState(START_IDX.map((i) => Z[i] ?? []));
    const seen: number[] = [];
    while (!st.done) {
      st = kStep(Z, st);
      seen.push(Math.round(stateInertia(Z, st) * 1000) / 1000);
    }
    expect(seen).toEqual([112.313, 78.706, 58.853, 27.796, 26.371, 24.809, 17.496, 8.496, 7.698, 7.605, 7.605]);
  });

  it('o começo 4 trava num mínimo pior (por isso o n_init)', () => {
    const r = kmeans(Z, pickCenters(Z, 4, START_SEEDS[1] ?? 0));
    expect(r.inertia).toBeGreaterThan(20);
  });
});

describe('começos e melhor de vários', () => {
  it('pickIndices sorteia índices distintos e determinísticos', () => {
    const idx = pickIndices(60, 4, 23);
    expect(new Set(idx).size).toBe(4);
    expect(pickIndices(60, 4, 23)).toEqual(idx);
    expect(pickIndices(2, 5, 1)).toHaveLength(2);
    expect(pickIndices(5, 0, 1)).toEqual([]);
  });

  it('k-means++ escolhe k centros da base e não trava com pontos repetidos', () => {
    const c = plusPlus(Z, 4, 1);
    expect(c).toHaveLength(4);
    for (const p of c) expect(Z.some((z) => dist2(z, p) === 0)).toBe(true);
    expect(plusPlus([[1, 1], [1, 1]], 3, 1)).toEqual([[1, 1]]);
    expect(plusPlus([], 2, 1)).toEqual([]);
  });

  it('com escala, k = 4 reencontra os 4 perfis de origem; sem escala, mistura', () => {
    const r = bestOf(Z, 4);
    expect(agreement(r.labels)).toBe(1);
    expect(agreement(bestOf(SHOP_X, 4).labels)).toBeLessThan(0.85);
  });
});

describe('cotovelo', () => {
  it('a curva cai a cada k e bate com o KMeans(n_init=50) do scikit-learn', () => {
    const c = elbowCurve(Z, 6);
    const skl = [120, 64.55456457429428, 26.951600122492167, 7.604605040490512, 5.792975840681718, 4.37260021413422];
    c.forEach((v, i) => expect(v).toBeCloseTo(skl[i] ?? 0, 8));
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeLessThan(c[i - 1] ?? 0);
  });

  it('o cotovelo dos clientes é k = 4', () => {
    expect(elbowK(elbowCurve(Z, 6))).toBe(4);
  });

  it('elbowK em curvas simples e nas bordas', () => {
    expect(elbowK([100, 20, 15, 14])).toBe(2);
    expect(elbowK([100, 80, 60, 40])).toBe(4);
    expect(elbowK([5])).toBe(1);
    expect(elbowK([])).toBe(0);
  });
});

describe('nomes dos grupos', () => {
  it('nameSegment compara o centro com a média da loja', () => {
    const avg = [10, 250];
    expect(nameSegment([20, 400], avg).name).toBe('VIP');
    expect(nameSegment([20, 80], avg).name).toBe('Fiéis do dia a dia');
    expect(nameSegment([3, 500], avg).name).toBe('Compra grande, rara');
    expect(nameSegment([3, 100], avg).name).toBe('Ocasionais');
  });

  it('summarize dá tamanho, centro em R$ e um nome diferente para cada grupo', () => {
    const r = bestOf(Z, 4);
    const s = summarize(SHOP_X, r.labels, 4);
    expect(s.map((g) => g.n)).toEqual([15, 15, 15, 15]);
    expect(new Set(s.map((g) => g.segment.name)).size).toBe(4);
    const vip = s.find((g) => g.segment.name === 'VIP');
    expect(vip?.center[0]).toBeCloseTo(17.07, 1);
    expect(vip?.center[1]).toBeCloseTo(379.9, 1);
    const empty = summarize(SHOP_X, SHOP_X.map(() => 0), 2)[1];
    expect(empty?.n).toBe(0);
    expect(empty?.center.every(Number.isFinite)).toBe(true);
  });

  it('brl', () => {
    expect(brl(1234.4)).toBe('R$ 1.234');
  });
});
