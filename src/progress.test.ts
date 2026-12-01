import { beforeEach, describe, expect, it } from 'vitest';
import {
  currentProgress,
  markDone,
  markSeen,
  onProgressChange,
  replaceProgress,
  resetProgress,
} from './progress';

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

describe('replaceProgress e onProgressChange', () => {
  beforeEach(() => resetProgress());

  it('trocar o progresso avisa quem escuta e vira o atual', () => {
    let calls = 0;
    const stop = onProgressChange(() => calls++);
    replaceProgress({ pca: { seen: [0], done: true } });
    expect(currentProgress()).toEqual({ pca: { seen: [0], done: true } });
    expect(calls).toBe(1);
    markSeen('pca', 1);
    expect(calls).toBe(2);
    stop();
    markSeen('pca', 2);
    expect(calls).toBe(2);
  });

  it('depois de trocar, a conclusão já existente não abre o modal de novo', () => {
    replaceProgress({ pca: { seen: [0], done: true } });
    expect(markDone('pca')).toBe(false);
  });
});
