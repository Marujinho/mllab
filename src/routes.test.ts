import { describe, expect, it } from 'vitest';
import { hrefOf, parseHash } from './routes';

describe('rotas', () => {
  it('a tela de privacidade vai e volta pelo hash (FR-11)', () => {
    expect(hrefOf({ screen: 'privacy' })).toBe('#privacidade');
    expect(parseHash('#privacidade')).toEqual({ screen: 'privacy' });
    expect(parseHash('#/privacidade')).toEqual({ screen: 'privacy' });
  });

  it('as rotas existentes continuam iguais', () => {
    expect(parseHash('')).toEqual({ screen: 'home' });
    expect(parseHash('#conceitos')).toEqual({ screen: 'concepts' });
    expect(parseHash('#aula-pca-3')).toEqual({ screen: 'lesson', lessonId: 'pca', step: 2 });
    expect(parseHash('#nada')).toEqual({ screen: 'not-found' });
  });
});
