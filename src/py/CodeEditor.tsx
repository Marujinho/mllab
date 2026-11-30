import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { outputText } from '../tutor/context';
import { setLiveCode, setLiveOutput } from '../tutor/live';
import { runPython, stopPython, usePyStatus, type RunResult } from './runtime';

/** Edições ficam guardadas enquanto a página estiver aberta, por passo. */
const edits = new Map<string, string>();

const KW = new Set(
  'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield'.split(' '),
);
const BUILTIN = new Set('print len range zip round sum min max abs list dict set int float str enumerate sorted isinstance'.split(' '));
const TOKEN = /(#[^\n]*)|([rfbu]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'))|(\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)/g;

function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of code.matchAll(TOKEN)) {
    const i = m.index;
    if (i > last) out.push(code.slice(last, i));
    const [text, com, str, num, word] = m;
    let cls: string | null = null;
    if (com) cls = 'tk-com';
    else if (str) cls = 'tk-str';
    else if (num) cls = 'tk-num';
    else if (word) {
      if (KW.has(word)) cls = 'tk-kw';
      else if (BUILTIN.has(word)) cls = 'tk-fn';
      else if (code[i + word.length] === '(') cls = 'tk-call';
    }
    out.push(cls ? <span key={k++} className={cls}>{text}</span> : text);
    last = i + text.length;
  }
  out.push(code.slice(last));
  // Linha final vazia precisa de altura para alinhar com o textarea.
  out.push('\n');
  return out;
}

interface Props {
  storageKey: string;
  initial: string;
  /** Código de teste rodado depois do código do aluno (desafios). */
  test?: string;
  onResult?: (r: RunResult) => void;
  runLabel?: string;
}

export function CodeEditor({ storageKey, initial, test, onResult, runLabel = 'Rodar' }: Props) {
  const [code, setCode] = useState(() => edits.get(storageKey) ?? initial);
  const [result, setResult] = useState<RunResult | null>(null);
  const [log, setLog] = useState('');
  const [busy, setBusy] = useState(false);
  const status = usePyStatus();
  const preRef = useRef<HTMLPreElement>(null);

  const update = (v: string) => {
    setCode(v);
    edits.set(storageKey, v);
    setLiveCode(storageKey, v); // o tutor lê o código como está agora
  };

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setLog('');
    const r = await runPython(code, { ...(test ? { test } : {}), onLog: setLog });
    setBusy(false);
    setLog('');
    setResult(r);
    setLiveOutput(storageKey, code, outputText(r));
    onResult?.(r);
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void run();
      return;
    }
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const t = e.currentTarget;
      const { selectionStart: s, selectionEnd: en } = t;
      const next = code.slice(0, s) + '    ' + code.slice(en);
      update(next);
      requestAnimationFrame(() => t.setSelectionRange(s + 4, s + 4));
    }
  };

  const lines = code.split('\n').length;
  const loadingMsg =
    log === 'stage:import'
      ? 'Baixando o Python (só na primeira vez)…'
      : log === 'stage:boot'
        ? 'Iniciando o Python…'
        : status === 'loading'
          ? 'Carregando o Python no navegador (só na primeira vez, alguns segundos)…'
          : log
            ? translateLog(log)
            : 'Rodando…';

  return (
    <div className="code">
      <div className="code-editor" style={{ height: `${Math.min(lines, 26) * 18 + 20}px` }}>
        <pre ref={preRef} aria-hidden="true" className="code-hl">
          {highlight(code)}
        </pre>
        <textarea
          className="code-input"
          value={code}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          aria-label="Código Python"
          onChange={(e) => update(e.target.value)}
          onKeyDown={onKey}
          onScroll={(e) => {
            if (preRef.current) {
              preRef.current.scrollTop = e.currentTarget.scrollTop;
              preRef.current.scrollLeft = e.currentTarget.scrollLeft;
            }
          }}
        />
      </div>
      <div className="code-bar">
        <button type="button" className="button primary" onClick={() => void run()} disabled={busy}>
          ▶ {runLabel}
        </button>
        {busy ? (
          <button type="button" className="button" onClick={() => stopPython()}>
            Parar
          </button>
        ) : null}
        {code !== initial && !busy ? (
          <button
            type="button"
            className="button"
            onClick={() => {
              update(initial);
              setResult(null);
            }}
          >
            Restaurar
          </button>
        ) : null}
        <span className="code-hint num">{busy ? loadingMsg : '⌘/Ctrl + Enter'}</span>
      </div>
      {result ? <Output r={result} /> : null}
    </div>
  );
}

function translateLog(t: string): string {
  const m = /^Loading (.+)$/.exec(t);
  if (m?.[1]) return `Baixando pacotes: ${m[1]}`;
  if (/^Loaded/.test(t)) return 'Pacotes prontos. Rodando…';
  return t;
}

/** Falha de teste: mostra só a mensagem do assert, sem o traceback. */
function friendly(err: string): string {
  const m = /AssertionError: ([\s\S]+)$/.exec(err);
  return m?.[1] ? `✗ ${m[1].trim()}` : err;
}

function Output({ r }: { r: RunResult }) {
  if (r.stopped)
    return (
      <div className="code-result">
        <pre className="code-out muted">Parado. O Python reinicia no próximo Rodar.</pre>
      </div>
    );
  const empty = !r.out.length && !r.error && !r.images.length;
  return (
    <div className="code-result">
      {r.out.length || empty ? (
        <pre className="code-out">
          {empty ? <span className="muted">(nada impresso)</span> : null}
          {r.out.map((o, i) => (
            <span key={i} className={o.err ? 'out-err' : undefined}>
              {o.text}
              {'\n'}
            </span>
          ))}
        </pre>
      ) : null}
      {r.error ? <pre className="code-out code-error">{friendly(r.error)}</pre> : null}
      {r.images.map((src, i) => (
        <img key={i} className="code-img" alt="Gráfico gerado pelo código" src={`data:image/png;base64,${src}`} />
      ))}
    </div>
  );
}
