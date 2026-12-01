import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { parkMiller } from '../src/data/rng';
import { PY_LESSONS } from '../src/lessons/py/index';
import { PY_RNG } from '../src/lessons/py/rng';

/**
 * Roda o Python das aulas num Python local: MLLAB_PYTHON, ou python3, com numpy, pandas,
 * scikit-learn e matplotlib instalados. Cada passo tem de rodar sem erro; cada desafio com
 * `solution` tem de passar no próprio teste.
 */
const PYTHON = process.env.MLLAB_PYTHON ?? 'python3';

function run(code: string): { ok: boolean; out: string } {
  const r = spawnSync(PYTHON, ['-I', '-'], {
    input: code,
    encoding: 'utf8',
    env: { ...process.env, MPLBACKEND: 'Agg', PYTHONIOENCODING: 'utf-8' },
    timeout: 110_000,
  });
  const err = r.error ? String(r.error) : '';
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}${err}` };
}

describe('Python local', () => {
  it('tem numpy, pandas, scikit-learn e matplotlib', () => {
    const r = run('import numpy, pandas, sklearn, matplotlib');
    expect(r.ok, `Instale as bibliotecas ou aponte MLLAB_PYTHON para um Python que as tenha.\n${r.out}`).toBe(true);
  });

  it('o sorteio em Python dá os mesmos números do laboratório', () => {
    const r = run(`${PY_RNG}\ng = Sorteio(42)\nprint(" ".join(repr(g.uniforme()) for _ in range(5)))\nprint(repr(g.normal()))`);
    const js = parkMiller(42);
    const expected = `${Array.from({ length: 5 }, () => String(js.next())).join(' ')}\n${String(js.normal())}`;
    expect(r.out.trim()).toBe(expected);
  });
});

for (const lesson of PY_LESSONS) {
  describe(lesson.id, () => {
    lesson.python.forEach((code, i) => {
      it(`passo ${i + 1} roda`, () => {
        const r = run(code);
        expect(r.ok, r.out).toBe(true);
      });
    });
    const { solution, test } = lesson.challenge;
    if (solution !== undefined) {
      it('o desafio tem solução que passa no teste', () => {
        const r = run(`${solution}\n${test}`);
        expect(r.ok, r.out).toBe(true);
      });
    }
  });
}
