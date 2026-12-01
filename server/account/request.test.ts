import { describe, expect, it } from 'vitest';
import { Refusal } from '../guard';
import { parseDeleteAccount, parseProgress } from './request';

const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof Refusal) return e.status;
    throw e;
  }
  return 200;
};

describe('parseProgress', () => {
  it('aceita progresso válido e ordena os passos', () => {
    expect(
      parseProgress({
        'base-de-dados': { seen: [4, 0], done: true, challenge: true },
        pca: { seen: [], done: false },
      }),
    ).toEqual({
      'base-de-dados': { seen: [0, 4], done: true, challenge: true },
      pca: { seen: [], done: false },
    });
    expect(parseProgress({})).toEqual({});
  });

  it('aceita da checagem (passo = número de passos) e recusa um além', () => {
    expect(status(() => parseProgress({ pca: { seen: [4], done: false } }))).toBe(200);
    expect(status(() => parseProgress({ pca: { seen: [5], done: false } }))).toBe(400);
  });

  it('recusa formas inválidas (400)', () => {
    const bad: unknown[] = [
      null,
      [],
      'x',
      { 'nao-existe': { seen: [], done: false } },
      { "x'; drop table lesson_progress--": { seen: [], done: false } },
      JSON.parse('{"__proto__": {"seen": [], "done": false}}'),
      { pca: null },
      { pca: { seen: [-1], done: false } },
      { pca: { seen: [1.5], done: false } },
      { pca: { seen: ['1'], done: false } },
      { pca: { seen: [1, 1], done: false } },
      { pca: { seen: 'x', done: false } },
      { pca: { seen: [], done: 'true' } },
      { pca: { seen: [] } },
      { pca: { seen: [], done: false, challenge: 1 } },
      { pca: { seen: [], done: false, userId: 'outro' } },
    ];
    for (const b of bad)
      expect(
        status(() => parseProgress(b)),
        JSON.stringify(b),
      ).toBe(400);
  });
});

describe('parseDeleteAccount', () => {
  it('só aceita { confirm: true }', () => {
    expect(status(() => parseDeleteAccount({ confirm: true }))).toBe(200);
    for (const b of [
      null,
      {},
      { confirm: 'true' },
      { confirm: false },
      { confirm: true, userId: 'x' },
    ])
      expect(
        status(() => parseDeleteAccount(b)),
        JSON.stringify(b),
      ).toBe(400);
  });
});
