import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { TutorErrorCode } from '../../src/tutor/protocol';
import { CREDENTIAL_VARS, transcript, type ProviderChunk, type ProviderInput, type TutorProvider } from './provider';

/**
 * A assinatura do Claude da própria pessoa, pelo `claude` que ela já tem instalado e logado,
 * em modo print. Como no system-design-practice (server/mentor/cli-provider.ts), mas sem
 * servidor MCP: nenhuma ferramenta, nenhum MCP, nenhum comando, sem settings nem CLAUDE.md,
 * sem sessão salva (FR-14, A02, A05).
 */
export function cliArgs(model: string, systemFile: string): string[] {
  return [
    '-p',
    '--tools',
    '',
    '--setting-sources',
    '',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
    '--permission-mode',
    'dontAsk',
    '--max-turns',
    '1',
    '--model',
    model,
    '--effort',
    'low',
    '--system-prompt-file',
    systemFile,
    '--output-format',
    'stream-json',
    '--include-partial-messages',
    '--verbose',
  ];
}

/** O ambiente sem credenciais de API, para o `claude` usar o login da assinatura (A04). */
export function subscriptionEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out = { ...env };
  for (const k of CREDENTIAL_VARS) Reflect.deleteProperty(out, k);
  return out;
}

/** `claude auth status --json` reduzido a um booleano na hora: ele também traz email e organização (A07). */
export function loggedInWithSubscription(json: string): boolean {
  try {
    const status = JSON.parse(json) as { loggedIn?: unknown; authMethod?: unknown };
    return status.loggedIn === true && status.authMethod === 'claude.ai';
  } catch {
    return false;
  }
}

function errorFromStatus(status: unknown): TutorErrorCode {
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'rate_limit';
  if (status === 529 || status === 503) return 'overloaded';
  return 'unknown';
}

/** Uma linha do stream-json → o que o chat precisa; qualquer outro evento é só sinal de vida. */
export function chunkOf(line: string): ProviderChunk | { type: 'result'; inputTokens: number; outputTokens: number } | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (m.type === 'stream_event') {
    const e = m.event as { type?: unknown; delta?: { type?: unknown; text?: unknown } } | undefined;
    if (e?.type === 'content_block_delta' && e.delta?.type === 'text_delta' && typeof e.delta.text === 'string')
      return { type: 'delta', text: e.delta.text };
    return { type: 'heartbeat' };
  }
  if (m.type === 'result') {
    if (m.is_error === true) return { type: 'error', code: errorFromStatus(m.api_error_status) };
    const u = (m.usage ?? {}) as Record<string, unknown>;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0);
    return {
      type: 'result',
      inputTokens: n(u.input_tokens) + n(u.cache_creation_input_tokens) + n(u.cache_read_input_tokens),
      outputTokens: n(u.output_tokens),
    };
  }
  return { type: 'heartbeat' };
}

export type SpawnFn = (
  command: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
) => ChildProcessWithoutNullStreams;

export type ExecFn = (command: string, args: string[], options: { env: NodeJS.ProcessEnv; timeout: number }) => Promise<string>;

const defaultExec: ExecFn = (command, args, options) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { ...options, encoding: 'utf8' }, (error, stdout) => {
      if (error) reject(new Error('claude auth status falhou', { cause: error }));
      else resolve(stdout);
    });
  });

const STATUS_TTL_MS = 60_000;
const MISS_TTL_MS = 5_000;

export function cliProvider(
  options: {
    env?: NodeJS.ProcessEnv;
    spawn?: SpawnFn;
    exec?: ExecFn;
    /** Diretório de trabalho vazio (sem CLAUDE.md). Padrão: um privado (mkdtemp, 0700), criado uma vez. */
    cwd?: string;
    now?: () => number;
  } = {},
): TutorProvider {
  const env = subscriptionEnv(options.env ?? process.env);
  const run: SpawnFn = options.spawn ?? ((c, a, o) => spawn(c, a, { ...o, stdio: 'pipe' }));
  const exec = options.exec ?? defaultExec;
  const now = options.now ?? Date.now;
  let dir: string | null = options.cwd ?? null;
  const workDir = () => (dir ??= mkdtempSync(join(tmpdir(), 'mllab-tutor-')));
  let cached: { at: number; value: boolean } | null = null;
  let checking: Promise<boolean> | null = null;

  return {
    id: 'subscription',
    available() {
      // "Logado" vale um minuto; "não logado" só alguns segundos, para quem acabou de fazer login.
      if (cached && now() - cached.at < (cached.value ? STATUS_TTL_MS : MISS_TTL_MS)) return Promise.resolve(cached.value);
      // Várias consultas ao mesmo tempo compartilham um único `claude auth status`.
      checking ??= exec('claude', ['auth', 'status', '--json'], { env, timeout: 5000 })
        .then(loggedInWithSubscription, () => false) // não instalado, demorou demais, ou não logado
        .then((value) => {
          cached = { at: now(), value };
          checking = null;
          return value;
        });
      return checking;
    },
    async *stream(input: ProviderInput, signal: AbortSignal): AsyncIterable<ProviderChunk> {
      const cwd = workDir();
      // Um arquivo por resposta: duas perguntas ao mesmo tempo nunca leem o prompt uma da outra.
      const systemFile = join(cwd, `system-${randomUUID()}.txt`);
      const cleanup = () => rmSync(systemFile, { force: true });
      let child: ChildProcessWithoutNullStreams;
      try {
        writeFileSync(systemFile, input.system, { mode: 0o600 });
        child = run('claude', cliArgs(input.model, systemFile), { cwd, env });
      } catch {
        cleanup();
        yield { type: 'error', code: 'unknown' };
        return;
      }
      const kill = () => child.kill('SIGTERM');
      signal.addEventListener('abort', kill, { once: true });
      // Um spawn que falha (claude não instalado) também fecha com código ≠ 0; isto só evita derrubar o servidor.
      child.on('error', () => undefined);
      const exited = new Promise<void>((resolve) => child.on('close', () => resolve()));
      child.stderr.resume(); // drenado, nunca logado: pode ecoar o prompt (A09)
      child.stdin.on('error', () => undefined);
      // O conteúdo da pessoa vai pela entrada padrão, nunca como argumento (A05).
      child.stdin.end([transcript(input.history), input.message].filter((p) => p !== '').join('\n\n'));

      let sawResult = false;
      try {
        for await (const line of createInterface({ input: child.stdout })) {
          const c = chunkOf(line);
          if (c === null) continue;
          if (c.type === 'result') {
            sawResult = true;
            yield { type: 'usage', inputTokens: c.inputTokens, outputTokens: c.outputTokens };
          } else {
            if (c.type === 'error') sawResult = true;
            yield c;
          }
        }
        await exited;
        // Sem linha de resultado não há resposta, diga o código de saída o que disser.
        if (!signal.aborted && !sawResult) yield { type: 'error', code: 'unknown' };
      } finally {
        signal.removeEventListener('abort', kill);
        if (child.exitCode === null) kill();
        cleanup();
      }
    },
  };
}
