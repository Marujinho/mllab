import { describe, expect, it } from 'vitest';
import { mergeProgress, sanitizeProgress } from './protocol';

describe('sanitizeProgress', () => {
  it('mantém o que é válido e ordena os passos', () => {
    expect(
      sanitizeProgress({ 'base-de-dados': { seen: [2, 0, 4], done: true, challenge: true } }),
    ).toEqual({
      'base-de-dados': { seen: [0, 2, 4], done: true, challenge: true },
    });
  });

  it('descarta aula desconhecida e passos fora da aula ou repetidos', () => {
    expect(
      sanitizeProgress({
        'aula-removida': { seen: [0], done: true },
        pca: { seen: [-1, 0, 0, 1.5, 5, 3], done: false },
      }),
    ).toEqual({ pca: { seen: [0, 3], done: false } });
  });

  it('corrige formas quebradas sem lançar', () => {
    const broken = { knn: { seen: 'x', done: 'sim' }, svm: null } as unknown as Parameters<
      typeof sanitizeProgress
    >[0];
    expect(sanitizeProgress(broken)).toEqual({ knn: { seen: [], done: false } });
  });

  it('não herda chaves do protótipo', () => {
    expect(sanitizeProgress(JSON.parse('{"__proto__": {"seen": [0], "done": true}}'))).toEqual({});
  });
});

describe('mergeProgress', () => {
  it('une passos, e concluída e desafio nunca voltam', () => {
    expect(
      mergeProgress(
        { pca: { seen: [2, 0], done: true }, knn: { seen: [1], done: false, challenge: true } },
        { pca: { seen: [1], done: false }, svm: { seen: [], done: true } },
      ),
    ).toEqual({
      pca: { seen: [0, 1, 2], done: true },
      knn: { seen: [1], done: false, challenge: true },
      svm: { seen: [], done: true },
    });
  });

  it('é comutativa e idempotente', () => {
    const a = { pca: { seen: [0], done: true } };
    const b = { pca: { seen: [3], done: false, challenge: true } };
    expect(mergeProgress(a, b)).toEqual(mergeProgress(b, a));
    expect(mergeProgress(a, a)).toEqual(a);
    expect(mergeProgress({}, {})).toEqual({});
  });
});
