import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { CodeEditor } from '../py/CodeEditor';
import { browserStorage } from '../theme/theme';

/** O código Python do passo atual; o LessonView fornece. */
export const StepCode = createContext<{ key: string; code: string } | null>(null);

type Tab = 'lab' | 'python';
const TAB_KEY = 'mllab:tab';
let tab: Tab = (() => {
  try {
    return browserStorage()?.getItem(TAB_KEY) === 'python' ? 'python' : 'lab';
  } catch {
    return 'lab';
  }
})();
const subs = new Set<() => void>();
function setTab(t: Tab) {
  tab = t;
  try {
    browserStorage()?.setItem(TAB_KEY, t);
  } catch {
    // Só nesta visita.
  }
  subs.forEach((f) => f());
}
const useTab = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => tab,
  );

/** Um passo: texto e figura isométrica à esquerda; laboratório ou Python à direita. */
export function StepLayout({ text, figure, lab }: { text: ReactNode; figure: ReactNode; lab?: ReactNode }) {
  const py = useContext(StepCode);
  const current = useTab();
  const show: Tab = py && (current === 'python' || !lab) ? 'python' : 'lab';
  return (
    <div className="step">
      <div className="step-side">
        <div className="step-text prose">{text}</div>
        <div className="stage-figure">{figure}</div>
      </div>
      <div className="stage-lab">
        {py ? (
          <div className="tabs-inline" role="tablist" aria-label="Ver como">
            {lab ? (
              <button type="button" role="tab" aria-selected={show === 'lab'} onClick={() => setTab('lab')}>
                Laboratório
              </button>
            ) : null}
            <button type="button" role="tab" aria-selected={show === 'python'} onClick={() => setTab('python')}>
              Python
            </button>
          </div>
        ) : null}
        {show === 'python' && py ? (
          <div role="tabpanel">
            <CodeEditor key={py.key} storageKey={py.key} initial={py.code} />
          </div>
        ) : (
          <div role="tabpanel">{lab}</div>
        )}
      </div>
    </div>
  );
}

export function Formula({ children }: { children: ReactNode }) {
  return <div className="formula num">{children}</div>;
}

export function Callout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="callout">
      <h4>{title}</h4>
      {children}
    </aside>
  );
}
