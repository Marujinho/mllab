import { describe, expect, it } from 'vitest';
import { completionAction } from './completion';
import { hrefOf } from './routes';

describe('completionAction', () => {
  it('leva à próxima aula quando ela existe', () => {
    expect(
      completionAction({ href: '#aula-l2-linear-regression', title: 'Regressão linear' }),
    ).toEqual({
      href: '#aula-l2-linear-regression',
      label: 'Próxima: Regressão linear →',
    });
  });

  it('volta ao início depois da última aula', () => {
    expect(completionAction()).toEqual({
      href: hrefOf({ screen: 'home' }),
      label: 'Voltar ao início',
    });
  });
});
