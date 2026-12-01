import { beforeEach, describe, expect, it } from 'vitest';
import { markDone, markSeen, resetProgress } from './progress';

describe('markDone', () => {
  beforeEach(() => resetProgress());

  it('devolve true só na transição para concluída', () => {
    expect(markDone('aula-a')).toBe(true);
    expect(markDone('aula-a')).toBe(false);
  });

  it('cada aula tem a sua transição', () => {
    expect(markDone('aula-a')).toBe(true);
    expect(markDone('aula-b')).toBe(true);
  });

  it('uma aula só vista ainda conclui', () => {
    markSeen('aula-a', 0);
    expect(markDone('aula-a')).toBe(true);
  });

  it('depois de zerar o progresso a aula conclui de novo', () => {
    markDone('aula-a');
    resetProgress();
    expect(markDone('aula-a')).toBe(true);
  });
});
