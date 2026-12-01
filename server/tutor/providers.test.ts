import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageStreamParams, BetaRawMessageStreamEvent } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { apiErrorCode, apiParams, apiProvider, type ApiStream, type FinalMessage } from './api-provider';
import { chunkOf, cliArgs, cliProvider, loggedInWithSubscription, subscriptionEnv, type SpawnFn } from './cli-provider';
import { fakeProvider } from './fake-provider';
import { transcript, type ProviderChunk, type ProviderInput } from './provider';

const input: ProviderInput = {
  system: 'papel do tutor',
  history: [
    { role: 'user', text: 'O que é feature?' },
    { role: 'tutor', text: 'Uma coluna de entrada.' },
  ],
  message: '<aula>Regressão linear</aula>\n<pergunta>Por que ao quadrado?</pergunta>',
  model: 'claude-opus-5-5',
};

async function collect(it: AsyncIterable<ProviderChunk>): Promise<ProviderChunk[]> {
  const out: ProviderChunk[] = [];
  for await (const c of it) out.push(c);
  return out;
}

const deltas = (cs: ProviderChunk[]) => cs.flatMap((c) => (c.type === 'delta' ? [c.text] : [])).join('');

describe('transcript', () => {
  it('vazio sem histórico; marca quem falou', () => {
    expect(transcript([])).toBe('');
    expect(transcript(input.history)).toContain('[aluno]\nO que é feature?');
    expect(transcript(input.history)).toContain('[tutor]\nUma coluna de entrada.');
  });
});

describe('cliArgs', () => {
  it('sem ferramentas, MCP, settings, comandos nem sessão; conteúdo nunca nos argumentos', () => {
    const args = cliArgs('claude-opus-5-5', '/tmp/x/system.txt');
    expect(args).toEqual([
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
      'claude-opus-5-5',
      '--effort',
      'low',
      '--system-prompt-file',
      '/tmp/x/system.txt',
      '--output-format',
      'stream-json',
      '--include-partial-messages',
      '--verbose',
    ]);
  });
});

describe('subscriptionEnv', () => {
  it('tira as credenciais de API e mantém o resto', () => {
    const env = subscriptionEnv({
      PATH: '/bin',
      ANTHROPIC_API_KEY: 'sk-x',
      ANTHROPIC_AUTH_TOKEN: 't',
      CLAUDE_CODE_OAUTH_TOKEN: 'o',
    });
    expect(env).toEqual({ PATH: '/bin' });
  });
});

describe('loggedInWithSubscription', () => {
  it('só true com login claude.ai', () => {
    expect(loggedInWithSubscription('{"loggedIn":true,"authMethod":"claude.ai","email":"a@b"}')).toBe(true);
    expect(loggedInWithSubscription('{"loggedIn":true,"authMethod":"api_key"}')).toBe(false);
    expect(loggedInWithSubscription('{"loggedIn":false}')).toBe(false);
    expect(loggedInWithSubscription('não é json')).toBe(false);
  });
});

describe('chunkOf', () => {
  it('texto, sinais de vida, resultado e erros', () => {
    const delta = { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Oi' } } };
    expect(chunkOf(JSON.stringify(delta))).toEqual({ type: 'delta', text: 'Oi' });
    expect(chunkOf(JSON.stringify({ type: 'stream_event', event: { type: 'message_start' } }))).toEqual({ type: 'heartbeat' });
    expect(chunkOf(JSON.stringify({ type: 'system' }))).toEqual({ type: 'heartbeat' });
    expect(chunkOf('{quebrado')).toBeNull();
    expect(
      chunkOf(JSON.stringify({ type: 'result', usage: { input_tokens: 10, cache_read_input_tokens: 5, output_tokens: 7 } })),
    ).toEqual({ type: 'result', inputTokens: 15, outputTokens: 7 });
    expect(chunkOf(JSON.stringify({ type: 'result', is_error: true, api_error_status: 401 }))).toEqual({ type: 'error', code: 'auth' });
    expect(chunkOf(JSON.stringify({ type: 'result', is_error: true, api_error_status: 429 }))).toEqual({
      type: 'error',
      code: 'rate_limit',
    });
    expect(chunkOf(JSON.stringify({ type: 'result', is_error: true, api_error_status: 529 }))).toEqual({
      type: 'error',
      code: 'overloaded',
    });
    expect(chunkOf(JSON.stringify({ type: 'result', is_error: true }))).toEqual({ type: 'error', code: 'unknown' });
  });
});

/** Um `claude` de mentira: um node de verdade que lê a entrada e imprime linhas de stream-json. */
function fakeClaude(script: string) {
  const calls: { command: string; args: string[]; env: NodeJS.ProcessEnv; cwd: string }[] = [];
  const run: SpawnFn = (command, args, options) => {
    calls.push({ command, args, env: options.env, cwd: options.cwd });
    return spawn(process.execPath, ['-e', script], { cwd: options.cwd, env: { PATH: process.env.PATH ?? '' }, stdio: 'pipe' });
  };
  return { run, calls };
}

const line = (o: unknown) => JSON.stringify(JSON.stringify(o));

describe('cliProvider', () => {
  it('available: logado na assinatura, com cache; sem claude → false', async () => {
    let calls = 0;
    let t = 0;
    const p = cliProvider({
      exec: () => {
        calls += 1;
        return Promise.resolve('{"loggedIn":true,"authMethod":"claude.ai"}');
      },
      now: () => t,
    });
    expect(await p.available()).toBe(true);
    expect(await p.available()).toBe(true);
    expect(calls).toBe(1);
    t = 61_000;
    await p.available();
    expect(calls).toBe(2);
    const missing = cliProvider({ exec: () => Promise.reject(new Error('ENOENT')) });
    expect(await missing.available()).toBe(false);
  });

  it('available: "não logado" expira rápido e consultas simultâneas compartilham uma só', async () => {
    let calls = 0;
    let t = 0;
    let logged = false;
    const p = cliProvider({
      exec: () => {
        calls += 1;
        return Promise.resolve(JSON.stringify({ loggedIn: logged, authMethod: 'claude.ai' }));
      },
      now: () => t,
    });
    expect(await Promise.all([p.available(), p.available(), p.available()])).toEqual([false, false, false]);
    expect(calls).toBe(1);
    logged = true;
    t = 6_000; // a pessoa fez login; em segundos o painel já vê
    expect(await p.available()).toBe(true);
    expect(calls).toBe(2);
  });

  it('repassa o texto, manda a pergunta por stdin, sem credenciais, e apaga o arquivo do sistema', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'mllab-test-'));
    const script = `
      let input = '';
      process.stdin.on('data', (d) => (input += d));
      process.stdin.on('end', () => {
        const ok = input.includes('Por que ao quadrado?') && input.includes('[aluno]');
        console.log(${line({ type: 'system' })});
        console.log(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: ok ? 'Para ' : 'ERRO ' } } }));
        console.log(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'não cancelar.' } } }));
        console.log(${line({ type: 'result', usage: { input_tokens: 3, output_tokens: 4 } })});
      });`;
    const f = fakeClaude(script);
    const p = cliProvider({ spawn: f.run, cwd, env: { PATH: '/bin', ANTHROPIC_API_KEY: 'sk-secreta' } });
    const out = await collect(p.stream(input, new AbortController().signal));
    expect(deltas(out)).toBe('Para não cancelar.');
    expect(out.at(-1)).toEqual({ type: 'usage', inputTokens: 3, outputTokens: 4 });
    expect(f.calls[0]?.command).toBe('claude');
    expect(f.calls[0]?.env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(f.calls[0]?.args.join(' ')).not.toContain('Por que ao quadrado');
    expect(readdirSync(cwd)).toEqual([]);
  });

  it('sem linha de resultado vira erro', async () => {
    const f = fakeClaude(`process.stdin.resume(); process.stdin.on('end', () => process.exit(1));`);
    const out = await collect(cliProvider({ spawn: f.run, cwd: mkdtempSync(join(tmpdir(), 'mllab-test-')) }).stream(input, new AbortController().signal));
    expect(out).toEqual([{ type: 'error', code: 'unknown' }]);
  });

  it('erro de autenticação vira auth', async () => {
    const f = fakeClaude(`process.stdin.resume(); process.stdin.on('end', () => console.log(${line({ type: 'result', is_error: true, api_error_status: 401 })}));`);
    const out = await collect(cliProvider({ spawn: f.run, cwd: mkdtempSync(join(tmpdir(), 'mllab-test-')) }).stream(input, new AbortController().signal));
    expect(out).toEqual([{ type: 'error', code: 'auth' }]);
  });

  it('abortar encerra o processo sem erro', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'mllab-test-'));
    const f = fakeClaude(
      `process.stdin.resume(); console.log(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'a' } } })); setInterval(() => {}, 1000);`,
    );
    const ctrl = new AbortController();
    const out: ProviderChunk[] = [];
    for await (const c of cliProvider({ spawn: f.run, cwd }).stream(input, ctrl.signal)) {
      out.push(c);
      ctrl.abort();
    }
    expect(out).toEqual([{ type: 'delta', text: 'a' }]);
    expect(readdirSync(cwd)).toEqual([]);
  });

  it('cria um diretório privado quando não recebe cwd', async () => {
    const f = fakeClaude(`process.stdin.resume(); process.stdin.on('end', () => console.log(${line({ type: 'result' })}));`);
    await collect(cliProvider({ spawn: f.run }).stream(input, new AbortController().signal));
    const dir = f.calls[0]?.cwd ?? '';
    expect(dir).toContain('mllab-tutor-');
    expect(existsSync(dir)).toBe(true);
  });
});

describe('apiParams', () => {
  it('modelo, sistema em cache, histórico, esforço baixo e fallback', () => {
    const p = apiParams(input);
    expect(p.model).toBe('claude-opus-5-5');
    expect(p.system).toEqual([{ type: 'text', text: 'papel do tutor', cache_control: { type: 'ephemeral' } }]);
    expect(p.messages).toEqual([
      { role: 'user', content: 'O que é feature?' },
      { role: 'assistant', content: 'Uma coluna de entrada.' },
      { role: 'user', content: input.message },
    ]);
    expect(p.output_config).toEqual({ effort: 'low' });
    expect(p.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(p.fallbacks).toBe('default');
    expect(p.tools).toBeUndefined();
  });
});

function fakeStream(
  events: BetaRawMessageStreamEvent[],
  final: FinalMessage,
  error?: unknown,
): ApiStream {
  return {
    async *[Symbol.asyncIterator]() {
      for (const e of events) yield e;
      if (error !== undefined) throw error;
    },
    finalMessage: () => Promise.resolve(final),
  };
}

const textDelta = (text: string): BetaRawMessageStreamEvent => ({
  type: 'content_block_delta',
  index: 0,
  delta: { type: 'text_delta', text },
});

const usage = { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 2, cache_read_input_tokens: 3 };

describe('apiProvider', () => {
  it('available só com ANTHROPIC_API_KEY', async () => {
    expect(await apiProvider({ env: {} }).available()).toBe(false);
    expect(await apiProvider({ env: { ANTHROPIC_API_KEY: 'sk' } }).available()).toBe(true);
  });

  it('sem chave responde auth', async () => {
    expect(await collect(apiProvider({ env: {} }).stream(input, new AbortController().signal))).toEqual([
      { type: 'error', code: 'auth' },
    ]);
  });

  it('repassa os deltas e o uso', async () => {
    let seen: BetaMessageStreamParams | undefined;
    const p = apiProvider({
      env: { ANTHROPIC_API_KEY: 'sk' },
      stream: (params) => {
        seen = params;
        return fakeStream([textDelta('Ao '), textDelta('quadrado.')], { usage: { ...usage }, stop_reason: 'end_turn' });
      },
    });
    const out = await collect(p.stream(input, new AbortController().signal));
    expect(deltas(out)).toBe('Ao quadrado.');
    expect(out.at(-1)).toEqual({ type: 'usage', inputTokens: 15, outputTokens: 5 });
    expect(seen?.model).toBe('claude-opus-5-5');
  });

  it('recusa vira erro refusal', async () => {
    const p = apiProvider({
      env: { ANTHROPIC_API_KEY: 'sk' },
      stream: () => fakeStream([], { usage: { ...usage }, stop_reason: 'refusal' }),
    });
    const out = await collect(p.stream(input, new AbortController().signal));
    expect(out.at(-1)).toEqual({ type: 'error', code: 'refusal' });
  });

  it('erro de rede no meio vira network; abortado fica em silêncio', async () => {
    const err = new Anthropic.APIConnectionError({ message: 'caiu' });
    const p = apiProvider({
      env: { ANTHROPIC_API_KEY: 'sk' },
      stream: () => fakeStream([textDelta('a')], { usage: { ...usage }, stop_reason: 'end_turn' }, err),
    });
    expect((await collect(p.stream(input, new AbortController().signal))).at(-1)).toEqual({ type: 'error', code: 'network' });
    const ctrl = new AbortController();
    ctrl.abort();
    expect(await collect(p.stream(input, ctrl.signal))).toEqual([{ type: 'delta', text: 'a' }]);
  });
});

describe('apiErrorCode', () => {
  it('mapeia os erros tipados do SDK', () => {
    const headers = new Headers();
    expect(apiErrorCode(new Anthropic.APIConnectionTimeoutError())).toBe('timeout');
    expect(apiErrorCode(new Anthropic.APIConnectionError({ message: 'x' }))).toBe('network');
    expect(apiErrorCode(new Anthropic.AuthenticationError(401, undefined, 'x', headers))).toBe('auth');
    expect(apiErrorCode(new Anthropic.PermissionDeniedError(403, undefined, 'x', headers))).toBe('auth');
    expect(apiErrorCode(new Anthropic.RateLimitError(429, undefined, 'x', headers))).toBe('rate_limit');
    expect(apiErrorCode(new Anthropic.InternalServerError(529, undefined, 'x', headers))).toBe('overloaded');
    expect(apiErrorCode(new Error('x'))).toBe('unknown');
  });
});

describe('fakeProvider', () => {
  it('ecoa a pergunta e para quando abortado', async () => {
    const out = await collect(fakeProvider('api', 0).stream(input, new AbortController().signal));
    expect(deltas(out)).toContain('Por que ao quadrado?');
    const ctrl = new AbortController();
    ctrl.abort();
    expect(await collect(fakeProvider('api', 0).stream(input, ctrl.signal))).toEqual([]);
  });
});
