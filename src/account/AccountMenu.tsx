import { useState } from 'react';
import { hrefOf } from '../routes';
import { signIn, signOut, useAccount } from './client';
import { DeleteAccountDialog } from './DeleteAccountDialog';

/** Entrar / nome, Sair e Apagar conta no cabeçalho. Sem login no site, não mostra nada (FR-13). */
export function AccountMenu() {
  const account = useAccount();
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [signInFailed, setSignInFailed] = useState(false);

  if (account.kind === 'off') return null;
  if (account.kind === 'loading')
    return <span className="account account-loading" aria-hidden="true" />;

  if (account.kind === 'out') {
    return (
      <div className="account">
        {signInFailed ? (
          <span className="account-message" role="alert">
            Não deu para abrir o login agora. Tente de novo.
          </span>
        ) : null}
        {account.message ? (
          <span className="account-message" role="status">
            {account.message}
          </span>
        ) : null}
        <a className="link-button" href={hrefOf({ screen: 'privacy' })}>
          Privacidade
        </a>
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setSignInFailed(false);
            void signIn().then((ok) => {
              if (ok) return;
              setBusy(false);
              setSignInFailed(true);
            });
          }}
        >
          Entrar com Google
        </button>
      </div>
    );
  }

  return (
    <div className="account">
      <span className="account-name" title="Conectado">
        {account.name}
      </span>
      {signOutFailed ? (
        <span className="account-message" role="alert">
          Não deu para sair agora. Tente de novo.
        </span>
      ) : null}
      <button
        type="button"
        className="button"
        onClick={() => {
          setSignOutFailed(false);
          void signOut().then((ok) => setSignOutFailed(!ok));
        }}
      >
        Sair
      </button>
      <button type="button" className="link-button" onClick={() => setDeleting(true)}>
        Apagar conta
      </button>
      {deleting ? <DeleteAccountDialog onClose={() => setDeleting(false)} /> : null}
    </div>
  );
}
