import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { fetchStatus, streamChat, TutorHttpError } from './api';
import { buildContext, copyPrompt, errorMessage, trimHistory } from './context';
import { getLive } from './live';
import { LIMITS, type ProviderId, type TutorContext, type TutorStatus, type TutorTurn } from './protocol';

/** A conversa e o rascunho de cada aula ficam só na memória da página (somem ao recarregar). */
const conversations = new Map<string, TutorTurn[]>();
const drafts = new Map<string, string>();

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
  const [turns, setTurnsState] = useState<TutorTurn[]>(() => conversations.get(lessonId) ?? []);
  const [draft, setDraftState] = useState(() => drafts.get(lessonId) ?? '');
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  /**
   * A conversa desta aula muda pelo mapa, não só pelo estado: uma resposta que termina depois de
   * o painel fechar ainda deixa a conversa certa para quando ele abrir de novo. O painel é montado
   * por aula (key no LessonView), então lessonId não muda durante a vida dele.
   */
  const setTurns = (fn: (t: TutorTurn[]) => TutorTurn[]) => {
    const next = fn(conversations.get(lessonId) ?? []);
    conversations.set(lessonId, next);
    if (mounted.current) setTurnsState(next);
  };
  const setDraft = (v: string) => {
    drafts.set(lessonId, v);
    if (mounted.current) setDraftState(v);
  };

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
      if (e.key !== 'Escape') return;
      // Com um modal aberto (ex.: aula concluída), o Esc é dele.
      if (document.querySelector('dialog[open]')) return;
      // Esc no editor de código da aula é do editor; fecha só com o foco no painel ou fora de campos.
      const a = document.activeElement;
      const typing = a instanceof HTMLTextAreaElement || a instanceof HTMLInputElement || a instanceof HTMLSelectElement;
      if (!typing || panelRef.current?.contains(a)) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current?.abort();
    };
  }, []);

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

  /** Aviso de conexão: aparece quando o tutor conecta e some sozinho, sem ocupar o chat (FR-7). */
  const [toast, setToast] = useState(false);
  useEffect(() => {
    if (!ready) return;
    setToast(true);
    const t = setTimeout(() => setToast(false), 4000);
    return () => clearTimeout(t);
  }, [ready]);

  const send = async () => {
    const message = draft.trim();
    if (!message || busy || !ready) return;
    setError(null);
    setBusy(true);
    const history = trimHistory(turns);
    setTurns((t) => [...t, { role: 'user', text: message }, { role: 'tutor', text: '' }]);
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
          } else if (e.type === 'done' && e.interrupted && got !== '' && !ctrl.signal.aborted) {
            setError('A resposta foi cortada antes do fim (longa ou demorada demais). Peça para continuar.');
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
      if (mounted.current) {
        setBusy(false);
        inputRef.current?.focus();
      }
      abort.current = null;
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
    <aside id="tutor" ref={panelRef} className="tutor" role="dialog" aria-label="Tirar dúvida com o tutor">
      <header className="tutor-head">
        <div>
          <span className="eyebrow">Tutor</span>
          <p className="tutor-where muted">
            {props.lessonTitle} · passo {props.step + 1}: {props.stepTitle}
          </p>
        </div>
        <div className="tutor-head-actions">
          {conn.kind === 'ready' && ready && conn.status.subscription && conn.status.api ? (
            <select
              aria-label="Provedor do tutor"
              value={provider}
              onChange={(e) => setProvider(e.target.value === 'api' ? 'api' : 'subscription')}
            >
              <option value="subscription">{PROVIDER_LABEL.subscription}</option>
              <option value="api">{PROVIDER_LABEL.api}</option>
            </select>
          ) : null}
          <button type="button" className="button" onClick={onClose}>
            Fechar
          </button>
        </div>
      </header>
      <hr className="tutor-rule" />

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

      <div className="tutor-body">
        {/* A região de status existe sempre; só o conteúdo muda, para o leitor de tela anunciar. */}
        <div role="status">
          {toast && conn.kind === 'ready' ? (
            <div className="tutor-toast">
              <p>
                Conectado por <strong>{PROVIDER_LABEL[provider]}</strong> ·{' '}
                <span className="num">{conn.status.model}</span>
              </p>
              {turns.length === 0 ? (
                <p className="muted">
                  Pergunte sobre este passo ou sobre o seu código. Ex.: “por que meu erro deu NaN?”, “o que muda se
                  eu aumentar o limiar?”.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="tutor-list" ref={listRef} aria-live="polite">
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
            <button type="button" className="link-button" onClick={() => setTurns(() => [])}>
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
