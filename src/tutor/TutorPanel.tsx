import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { fetchStatus, streamChat, TutorHttpError } from './api';
import { buildContext, copyPrompt, errorMessage, trimHistory } from './context';
import { getLive } from './live';
import { LIMITS, type ProviderId, type TutorContext, type TutorStatus, type TutorTurn } from './protocol';

/** A conversa de cada aula fica só na memória da página (some ao recarregar). */
const conversations = new Map<string, TutorTurn[]>();

interface Props {
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  step: number;
  stepTitle: string;
  /** Chave do editor do passo (`<aula>/<passo>` ou `<aula>/desafio`) e o código original dele. */
  codeKey: string;
  initialCode: string;
  onClose: () => void;
}

type Conn = { kind: 'loading' } | { kind: 'none' } | { kind: 'ready'; status: TutorStatus };

const PROVIDER_LABEL: Record<ProviderId, string> = { subscription: 'Assinatura do Claude', api: 'API key' };

/** Texto do tutor: parágrafos e blocos ``` como código. Sem HTML: tudo vira texto (A05). */
function Answer({ text }: { text: string }) {
  const parts = text.split('```');
  const out: ReactNode[] = parts.map((p, i) => {
    if (i % 2 === 1) {
      const code = p.replace(/^[a-zA-Z0-9_-]*\n/, '');
      return (
        <pre key={i} className="code-out tutor-code">
          {code.replace(/\n$/, '')}
        </pre>
      );
    }
    return p.trim() ? (
      <p key={i} className="tutor-text">
        {p.trim()}
      </p>
    ) : null;
  });
  return <>{out}</>;
}

export function TutorPanel(props: Props) {
  const { lessonId, onClose } = props;
  const [conn, setConn] = useState<Conn>({ kind: 'loading' });
  const [provider, setProvider] = useState<ProviderId>('subscription');
  const [turns, setTurns] = useState<TutorTurn[]>(() => conversations.get(lessonId) ?? []);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const check = () => {
    setConn({ kind: 'loading' });
    void fetchStatus().then((s) => {
      if (!s) return setConn({ kind: 'none' });
      setConn({ kind: 'ready', status: s });
      if (!s.subscription && s.api) setProvider('api');
      if (s.subscription) setProvider('subscription');
    });
  };

  useEffect(check, []);
  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Outra aula: outra conversa.
  useEffect(() => {
    abort.current?.abort();
    setTurns(conversations.get(lessonId) ?? []);
    setError(null);
  }, [lessonId]);
  useEffect(() => {
    conversations.set(lessonId, turns);
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [lessonId, turns]);
  useEffect(() => () => abort.current?.abort(), []);

  /** O contexto na hora da pergunta: o texto do passo vem da tela, o código do editor. */
  const context = (): TutorContext => {
    const live = getLive(props.codeKey);
    const stepText = document.querySelector('.lesson-panel .step-text')?.textContent ?? '';
    return buildContext({
      moduleTitle: props.moduleTitle,
      lessonTitle: props.lessonTitle,
      step: props.step,
      stepTitle: props.stepTitle,
      stepText,
      code: live?.code ?? props.initialCode,
      output: live?.output ?? '',
    });
  };

  const ready = conn.kind === 'ready' && (conn.status.subscription || conn.status.api);

  const send = async () => {
    const message = draft.trim();
    if (!message || busy || conn.kind !== 'ready') return;
    setError(null);
    setBusy(true);
    const history = trimHistory(turns);
    setTurns([...turns, { role: 'user', text: message }, { role: 'tutor', text: '' }]);
    setDraft('');
    const ctrl = new AbortController();
    abort.current = ctrl;
    let got = '';
    const restore = () => {
      // Sem resposta: a pergunta volta para o campo e a troca some (FR-16).
      if (got === '') {
        setTurns((t) => t.slice(0, -2));
        setDraft(message);
      }
    };
    try {
      await streamChat(
        { provider, message, context: context(), history },
        (e) => {
          if (e.type === 'delta') {
            got += e.text;
            setTurns((t) => [...t.slice(0, -1), { role: 'tutor', text: got }]);
          } else if (e.type === 'error') {
            setError(errorMessage(e.code));
          }
        },
        ctrl.signal,
      );
      restore();
    } catch (err) {
      if (!ctrl.signal.aborted) {
        if (err instanceof TutorHttpError) setError(err.status === 409 && err.reason.includes('andamento') ? errorMessage('busy') : err.reason);
        else setError(errorMessage('offline'));
      }
      restore();
    } finally {
      setBusy(false);
      abort.current = null;
      inputRef.current?.focus();
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyPrompt(context(), draft));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Não consegui copiar. Selecione e copie o texto da sua pergunta manualmente.');
    }
  };

  return (
    <aside id="tutor" className="tutor" role="dialog" aria-label="Tirar dúvida com o tutor">
      <header className="tutor-head">
        <div>
          <span className="eyebrow">Tutor</span>
          <p className="tutor-where muted">
            {props.lessonTitle} · passo {props.step + 1}: {props.stepTitle}
          </p>
        </div>
        <button type="button" className="button" onClick={onClose}>
          Fechar
        </button>
      </header>

      {conn.kind === 'loading' ? <p className="muted tutor-note">Procurando o tutor…</p> : null}
      {conn.kind === 'none' ? (
        <div className="tutor-note">
          <p>
            O tutor precisa do servidor local. Rode o projeto com <code>pnpm dev</code> e abra{' '}
            <code>http://127.0.0.1:5174</code>.
          </p>
          <p className="muted">Enquanto isso, copie a pergunta com o contexto da aula e cole em qualquer chat.</p>
        </div>
      ) : null}
      {conn.kind === 'ready' && !ready ? (
        <div className="tutor-note">
          <p>Nenhum login encontrado. Conecte um dos dois e clique em “Verificar de novo”:</p>
          <ul>
            <li>
              <strong>Assinatura do Claude</strong>: instale o Claude Code e rode <code>claude</code> uma vez para
              fazer login.
            </li>
            <li>
              <strong>API key</strong>: rode <code>ANTHROPIC_API_KEY=sk-… pnpm dev</code>.
            </li>
          </ul>
          <button type="button" className="button" onClick={check}>
            Verificar de novo
          </button>
        </div>
      ) : null}
      {conn.kind === 'ready' && ready ? (
        <div className="tutor-conn">
          {conn.status.subscription && conn.status.api ? (
            <label>
              <span className="muted">Conectado por</span>{' '}
              <select value={provider} onChange={(e) => setProvider(e.target.value === 'api' ? 'api' : 'subscription')}>
                <option value="subscription">{PROVIDER_LABEL.subscription}</option>
                <option value="api">{PROVIDER_LABEL.api}</option>
              </select>
            </label>
          ) : (
            <span className="muted">
              Conectado por <strong>{PROVIDER_LABEL[provider]}</strong>
            </span>
          )}
          <span className="muted num">{conn.status.model}</span>
        </div>
      ) : null}

      <div className="tutor-list" ref={listRef} aria-live="polite">
        {turns.length === 0 && ready ? (
          <p className="muted tutor-note">
            Pergunte sobre este passo ou sobre o seu código. Ex.: “por que meu erro deu NaN?”, “o que muda se eu
            aumentar o limiar?”.
          </p>
        ) : null}
        {turns.map((t, i) => (
          <div key={i} className={`tutor-msg from-${t.role}`}>
            {t.role === 'user' ? (
              <p className="tutor-text">{t.text}</p>
            ) : t.text ? (
              <Answer text={t.text} />
            ) : (
              <p className="muted tutor-text">Pensando…</p>
            )}
          </div>
        ))}
      </div>

      {error ? (
        <p className="tutor-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="tutor-input">
        <textarea
          ref={inputRef}
          value={draft}
          maxLength={LIMITS.message}
          rows={3}
          placeholder={ready ? 'Sua dúvida (Enter envia, Shift+Enter quebra linha)' : 'Escreva sua dúvida para copiar'}
          aria-label="Sua dúvida"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
        />
        <div className="row">
          {busy ? (
            <button type="button" className="button" onClick={() => abort.current?.abort()}>
              Parar
            </button>
          ) : (
            <button type="button" className="button primary" disabled={!ready || !draft.trim()} onClick={() => void send()}>
              Perguntar
            </button>
          )}
          <button type="button" className="button" onClick={() => void copy()}>
            {copied ? 'Copiado ✓' : 'Copiar pergunta com contexto'}
          </button>
          {turns.length && !busy ? (
            <button type="button" className="link-button" onClick={() => setTurns([])}>
              limpar
            </button>
          ) : null}
        </div>
        <p className="muted tutor-privacy">
          A pergunta, o texto do passo e o seu código vão para o Claude (Anthropic) quando você pergunta.
        </p>
      </div>
    </aside>
  );
}
