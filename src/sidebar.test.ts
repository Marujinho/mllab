import { describe, expect, it } from 'vitest';
import { readSidebar, storeSidebar } from './sidebar';

const store = (v: string | null) => ({ getItem: () => v });

describe('readSidebar', () => {
  it('lê o estado salvo', () => {
    expect(readSidebar(store('closed'))).toBe('closed');
    expect(readSidebar(store('open'))).toBe('open');
  });

  it('abre a trilha quando não há valor ou o valor é inválido', () => {
    expect(readSidebar(store(null))).toBe('open');
    expect(readSidebar(store('x'))).toBe('open');
    expect(readSidebar(store('{}'))).toBe('open');
    expect(readSidebar(store('CLOSED'))).toBe('open');
  });

  it('abre a trilha sem storage ou quando ele lança', () => {
    expect(readSidebar(null)).toBe('open');
    expect(
      readSidebar({
        getItem: () => {
          throw new Error('bloqueado');
        },
      }),
    ).toBe('open');
  });
});

describe('storeSidebar', () => {
  it('grava na chave mllab:sidebar', () => {
    const saved: Record<string, string> = {};
    storeSidebar('closed', { setItem: (k, v) => (saved[k] = v) });
    expect(saved).toEqual({ 'mllab:sidebar': 'closed' });
  });

  it('não propaga erro do storage', () => {
    expect(() =>
      storeSidebar('open', {
        setItem: () => {
          throw new Error('cheio');
        },
      }),
    ).not.toThrow();
    expect(() => storeSidebar('open', null)).not.toThrow();
  });
});
