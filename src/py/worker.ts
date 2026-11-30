/// <reference lib="webworker" />
/**
 * Roda Python no navegador com Pyodide, fora da thread da interface. O núcleo vem da CDN
 * (ou de VITE_PYODIDE_URL); NumPy, pandas, scikit-learn e matplotlib são baixados na primeira
 * vez que um código os importa, e o navegador guarda em cache.
 */

export const PYODIDE_VERSION = '314.0.8';
/**
 * De onde vem o Pyodide. Padrão: CDN do jsDelivr. VITE_PYODIDE_URL troca por outra cópia; um
 * caminho relativo (../pyodide/) é resolvido a partir deste worker, para hospedar o Python junto
 * com o app em ambientes que bloqueiam downloads de outros sites.
 */
const BASE: string = new URL(
  (import.meta.env.VITE_PYODIDE_URL as string | undefined) ??
    `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`,
  self.location.href,
).href;

interface PyProxy {
  destroy(): void;
  toJs(): unknown;
}
interface Pyodide {
  globals: { get(name: string): () => PyProxy };
  setStdout(o: { batched: (s: string) => void }): void;
  setStderr(o: { batched: (s: string) => void }): void;
  loadPackagesFromImports(code: string, o?: { messageCallback?: (m: string) => void; errorCallback?: (m: string) => void }): Promise<unknown>;
  runPythonAsync(code: string, o?: { globals?: PyProxy; filename?: string }): Promise<unknown>;
}

export interface RunRequest {
  id: number;
  code: string;
  test?: string;
  theme: 'light' | 'dark';
}

export type WorkerMessage =
  | { type: 'status'; status: 'loading' | 'ready' }
  | { type: 'log'; id: number; text: string }
  | { type: 'done'; id: number; out: { err: boolean; text: string }[]; error: string | null; images: string[] };

const post = (m: WorkerMessage) => postMessage(m);

let boot: Promise<Pyodide> | null = null;
function pyodide(id: number): Promise<Pyodide> {
  boot ??= (async () => {
    post({ type: 'status', status: 'loading' });
    // Checagens rápidas: alguns ambientes (visualizadores com CSP restrita) bloqueiam
    // WebAssembly ou downloads, e aí o Pyodide fica parado sem dar erro.
    try {
      await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
    } catch {
      throw new Error('esta página não permite rodar WebAssembly, que o Python precisa');
    }
    try {
      const r = await fetch(`${BASE}pyodide-lock.json`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (err) {
      throw new Error(`esta página não consegue baixar os arquivos do Python (${String(err)})`);
    }
    post({ type: 'log', id, text: 'stage:import' });
    let mod: { loadPyodide(o: { indexURL: string }): Promise<Pyodide> };
    try {
      mod = (await import(/* @vite-ignore */ `${BASE}pyodide.mjs`)) as typeof mod;
    } catch (err) {
      throw new Error(`não baixou o pyodide.mjs (${String(err)})`);
    }
    post({ type: 'log', id, text: 'stage:boot' });
    try {
      const py = await mod.loadPyodide({ indexURL: BASE });
      post({ type: 'status', status: 'ready' });
      return py;
    } catch (err) {
      throw new Error(`o núcleo do Python não iniciou (${String(err)})`);
    }
  })();
  return boot;
}

/** Tira do traceback os quadros internos do Pyodide; sobra só o código do aluno. */
function cleanTraceback(raw: string): string {
  const lines = raw.replace(/^PythonError:\s*/, '').split('\n');
  const out: string[] = [];
  let skipCode = false;
  for (const line of lines) {
    if (/^\s+File "/.test(line)) {
      skipCode = /\/lib\/python|_pyodide|<exec>/.test(line);
      if (!skipCode) out.push(line);
      continue;
    }
    if (skipCode && /^\s{4,}/.test(line)) continue;
    skipCode = false;
    out.push(line);
  }
  return out.join('\n').trim();
}

const MPL_SETUP = (theme: 'light' | 'dark') => {
  const fg = theme === 'dark' ? '#fafafa' : '#09090b';
  const muted = theme === 'dark' ? '#a1a1aa' : '#52525b';
  const grid = theme === 'dark' ? '#27272a' : '#e4e4e7';
  return `
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as _plt
_plt.close("all")
matplotlib.rcParams.update({
    "figure.facecolor": "none", "axes.facecolor": "none", "savefig.facecolor": "none",
    "figure.figsize": (5.2, 3.4), "font.size": 9,
    "text.color": "${fg}", "axes.labelcolor": "${muted}", "axes.edgecolor": "${muted}",
    "xtick.color": "${muted}", "ytick.color": "${muted}", "axes.linewidth": 0.9,
    "axes.grid": True, "grid.color": "${grid}", "grid.linewidth": 0.8,
    "axes.spines.top": False, "axes.spines.right": False,
    "axes.prop_cycle": matplotlib.cycler(color=["${fg}", "${muted}", "#22c55e", "#f59e0b", "#ef4444"]),
    "lines.linewidth": 1.4, "scatter.marker": "o",
})
`;
};

const MPL_COLLECT = `
import sys
_imgs = []
if "matplotlib.pyplot" in sys.modules:
    import io, base64
    import matplotlib.pyplot as _plt
    for _n in _plt.get_fignums():
        _buf = io.BytesIO()
        _plt.figure(_n).savefig(_buf, format="png", dpi=120, bbox_inches="tight")
        _imgs.append(base64.b64encode(_buf.getvalue()).decode())
    _plt.close("all")
_imgs
`;

onmessage = async (e: MessageEvent<RunRequest>) => {
  const { id, code, test, theme } = e.data;
  const out: { err: boolean; text: string }[] = [];
  let error: string | null = null;
  let images: string[] = [];
  try {
    const py = await pyodide(id);
    py.setStdout({ batched: (text) => out.push({ err: false, text }) });
    py.setStderr({ batched: (text) => out.push({ err: true, text }) });
    const all = `${code}\n${test ?? ''}`;
    await py.loadPackagesFromImports(all, {
      messageCallback: (text) => post({ type: 'log', id, text }),
      errorCallback: (text) => post({ type: 'log', id, text }),
    });
    const ns = py.globals.get('dict')();
    try {
      if (/\bmatplotlib\b/.test(all)) await py.runPythonAsync(MPL_SETUP(theme), { globals: ns });
      await py.runPythonAsync(code, { globals: ns, filename: 'aula.py' });
      if (test) await py.runPythonAsync(test, { globals: ns, filename: 'teste.py' });
    } catch (err) {
      error = cleanTraceback(String(err));
    }
    try {
      const r = (await py.runPythonAsync(MPL_COLLECT, { globals: ns })) as PyProxy | undefined;
      if (r) {
        images = r.toJs() as string[];
        r.destroy();
      }
    } catch {
      // Sem figuras.
    }
    ns.destroy();
  } catch (err) {
    error = `Não consegui carregar o Python: ${err instanceof Error ? err.message : String(err)}.\nRodando o projeto localmente (pnpm dev) o Python funciona.`;
    boot = null;
  }
  post({ type: 'done', id, out, error, images });
};
