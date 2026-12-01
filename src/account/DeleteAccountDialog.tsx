import { useEffect, useRef, useState } from 'react';
import { deleteAccount } from './client';

/**
 * Confirmação de "Apagar conta" (FR-10). Mesmo molde do CompletionDialog: <dialog> nativo,
 * foco inicial no botão seguro (Cancelar) e o foco volta para quem abriu.
 */
export function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [before] = useState(() => document.activeElement);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    }
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, [before]);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const result = await deleteAccount();
    if (result === 'ok') return onClose();
    setBusy(false);
    setError(
      result === 'stale'
        ? 'Por segurança, saia e entre de novo para apagar a conta. Nada foi apagado.'
        : 'Não deu para apagar agora. Nada foi apagado; tente de novo.',
    );
  };

  return (
    <dialog
      ref={ref}
      className="completion danger"
      aria-labelledby="delete-title"
      aria-describedby="delete-desc"
      aria-modal="true"
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation();
      }}
    >
      <div className="completion-body">
        <h2 id="delete-title">Apagar a conta?</h2>
        <p id="delete-desc">
          Seu nome, e-mail, sessões e todo o progresso salvo na conta são apagados agora. Não dá
          para desfazer.
        </p>
        {error ? (
          <p className="tutor-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="completion-actions">
          <button
            ref={cancelRef}
            type="button"
            className="button"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="button button-danger"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy ? 'Apagando…' : 'Apagar conta'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
