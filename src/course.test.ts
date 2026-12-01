import { describe, expect, it } from 'vitest';
import { CONCEPTS } from './Concepts';
import { CATALOG, stepCountOf } from './lessons/catalog';
import { COURSE, LESSONS, lessonById } from './lessons/course';
import { PY_LESSONS } from './lessons/py/index';

describe('trilha do curso', () => {
  it('o catálogo sem React bate com as aulas: mesmos ids, ordem e passos', () => {
    expect(CATALOG.map((l) => [l.id, l.steps])).toEqual(LESSONS.map((l) => [l.id, l.steps.length]));
    expect(stepCountOf('base-de-dados')).toBe(4);
    expect(stepCountOf('nao-existe')).toBeUndefined();
    expect(stepCountOf('__proto__')).toBeUndefined();
  });

  it('ids de aula únicos e no formato da rota', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]{0,63}$/);
  });

  it('toda aula tem 4 passos, um Python por passo, 3 perguntas válidas e até 12 min (FR-7, G3)', () => {
    for (const l of LESSONS) {
      expect(l.steps, l.id).toHaveLength(4);
      expect(l.python, l.id).toHaveLength(4);
      expect(l.quiz, l.id).toHaveLength(3);
      expect(l.minutes, l.id).toBeLessThanOrEqual(12);
      expect(l.challenge.test.trim(), l.id).not.toBe('');
      for (const q of l.quiz) {
        expect(q.answer, `${l.id}: ${q.q}`).toBeGreaterThanOrEqual(0);
        expect(q.answer, `${l.id}: ${q.q}`).toBeLessThan(q.options.length);
        expect(q.why.trim()).not.toBe('');
      }
    }
  });

  it('as aulas novas têm um desafio com solução (verificada pelo pnpm check:python)', () => {
    const old = new Set(['o-que-e-ml', 'regressao-linear', 'gradiente-descendente']);
    for (const l of LESSONS.filter((x) => !old.has(x.id))) expect(l.challenge.solution, l.id).toBeTruthy();
  });

  it('todo módulo com aulas está no registro do Python', () => {
    const py = new Set(PY_LESSONS.map((p) => p.id));
    for (const l of LESSONS) expect(py.has(l.id), l.id).toBe(true);
  });

  it('todo módulo tem título e aulas ou itens "em breve"', () => {
    for (const m of COURSE) expect(m.lessons.length + (m.soon?.length ?? 0), m.id).toBeGreaterThan(0);
  });
});

describe('glossário', () => {
  it('termos únicos, cada um apontando para uma aula e um passo que existem (FR-9)', () => {
    const terms = CONCEPTS.map((c) => c.term.toLowerCase());
    expect(new Set(terms).size).toBe(terms.length);
    for (const c of CONCEPTS) {
      const l = lessonById(c.lesson);
      expect(l, c.term).toBeDefined();
      expect(c.step, c.term).toBeGreaterThanOrEqual(0);
      expect(c.step, c.term).toBeLessThan(l?.steps.length ?? 0);
    }
  });
});
