import { useEffect, useRef, useState } from 'react';
import { completionAction } from './completion';

interface Props {
  lessonTitle: string;
  next?: { href: string; title: string };
  onClose: () => void;
}

/**
 * Parabéns ao concluir uma aula. O <dialog> nativo em modo modal deixa o resto da página inerte
 * (o Tab fica aqui dentro), desenha o fundo e fecha com Esc.
 */
export function CompletionDialog({ lessonTitle, next, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const action = completionAction(next);
  // Quem tinha o foco antes de abrir, lido uma vez: o foco volta para ele ao fechar.
  const [before] = useState(() => document.activeElement);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Sem close() aqui: ele dispara o evento 'close' depois, que chamaria onClose (e no StrictMode
    // fecharia o modal recém-aberto). Sair do DOM já tira o dialog da camada do topo.
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, [before]);

  return (
    <dialog
      ref={ref}
      className="completion"
      aria-labelledby="completion-title"
      aria-modal="true"
      onClose={onClose}
      onClick={(e) => {
        // Só o fundo: o conteúdo ocupa o dialog inteiro, então um clique no próprio dialog é fora dele.
        if (e.target === ref.current) onClose();
      }}
      onKeyDown={(e) => {
        // O tutor também fecha com Esc (listener na window); aqui o Esc é só do modal.
        if (e.key === 'Escape') e.stopPropagation();
      }}
    >
      <div className="completion-body">
        <h2 id="completion-title">Parabéns!</h2>
        <p>
          Você concluiu <strong>{lessonTitle}</strong>.
        </p>
        {next ? null : <p className="muted">Você terminou todas as aulas disponíveis.</p>}
        <div className="completion-actions">
          <a className="button primary" href={action.href} onClick={onClose}>
            {action.label}
          </a>
          <button type="button" className="button" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </dialog>
  );
}
