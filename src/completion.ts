import { hrefOf } from './routes';

/** O botão principal do modal de aula concluída: a próxima aula, ou o início depois da última. */
export function completionAction(next?: { href: string; title: string }): {
  href: string;
  label: string;
} {
  return next
    ? { href: next.href, label: `Próxima: ${next.title} →` }
    : { href: hrefOf({ screen: 'home' }), label: 'Voltar ao início' };
}
