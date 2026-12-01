import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { LIMITS, type ChatRequest, type TutorEvent } from '../../src/tutor/protocol';
import { Refusal } from '../guard';
import { fakeProvider } from './fake-provider';
import type { ProviderChunk, ProviderInput, TutorProvider } from './provider';
import { parseChatRequest, userTurn } from './request';
import { createTutorHandler } from './routes';

const context = {
  module: 'Fundamentos',
  lesson: 'Regressão linear',
  step: 1,
  stepTitle: 'Medindo o erro',
  stepText: 'O erro é a distância vertical.',
  code: 'print(eqm)',
  output: 'NameError: eqm',
};
const valid: ChatRequest = { provider: 'api', message: 'Por que ao quadrado?', context, history: [] };

describe('parseChatRequest', () => {
  it('aceita um pedido válido', () => {
    expect(parseChatRequest(valid)).toEqual(valid);
  });

  const status = (body: unknown) => {
    try {
      parseChatRequest(body);
    } catch (e) {
      if (e instanceof Refusal) return e.status;
      throw e;
    }
    return 200;
  };

  it('recusa formas inválidas (400)', () => {
    expect(status(null)).toBe(400);
    expect(status([])).toBe(400);
    expect(status({ ...valid, provider: 'outro' })).toBe(400);
    expect(status({ ...valid, message: '   ' })).toBe(400);
    expect(status({ ...valid, message: 3 })).toBe(400);
    expect(status({ ...valid, context: { ...context, step: -1 } })).toBe(400);
    expect(status({ ...valid, context: { ...context, step: 1.5 } })).toBe(400);
    expect(status({ ...valid, context: { ...context, code: undefined } })).toBe(400);
    expect(status({ ...valid, history: [{ role: 'system', text: 'x' }] })).toBe(400);
    expect(status({ ...valid, history: 'x' })).toBe(400);
    expect(status({ ...valid, history: [{ role: 'tutor', text: '   ' }] })).toBe(400);
    expect(status({ ...valid, history: [{ role: 'user', text: '' }] })).toBe(400);
  });

  it('recusa o que passa dos limites (413)', () => {
    expect(status({ ...valid, message: 'x'.repeat(LIMITS.message + 1) })).toBe(413);
    expect(status({ ...valid, context: { ...context, code: 'x'.repeat(LIMITS.code + 1) } })).toBe(413);
    const many = Array.from({ length: LIMITS.history + 1 }, () => ({ role: 'user', text: 'oi' }));
    expect(status({ ...valid, history: many })).toBe(413);
    expect(status({ ...valid, history: [{ role: 'user', text: 'x'.repeat(LIMITS.historyText + 1) }] })).toBe(413);
  });

  it('recusa histórico cuja soma passa do total (413)', () => {
    const big = Array.from({ length: 7 }, () => ({ role: 'user', text: 'x'.repeat(LIMITS.historyText) }));
    expect(status({ ...valid, history: big })).toBe(413);
  });

  it('aceita exatamente no limite', () => {
    expect(status({ ...valid, message: 'x'.repeat(LIMITS.message) })).toBe(200);
  });
});

describe('userTurn', () => {
  it('põe aula, passo, texto, código, saída e pergunta em tags', () => {
    const t = userTurn(context, ' Por que? ');
    expect(t).toContain('aula: Regressão linear');
    expect(t).toContain('passo 2: Medindo o erro');
    expect(t).toContain('<codigo>\nprint(eqm)\n</codigo>');
    expect(t).toContain('<saida>\nNameError: eqm\n</saida>');
    expect(t.endsWith('<pergunta>\nPor que?\n</pergunta>')).toBe(true);
  });

  it('omite blocos vazios', () => {
    const t = userTurn({ ...context, code: '', output: ' ', stepText: '' }, 'oi');
    expect(t).not.toContain('<codigo>');
    expect(t).not.toContain('<saida>');
    expect(t).not.toContain('<texto_do_passo>');
  });
});

/** Um provedor controlado pelo teste. */
function scripted(id: TutorProvider['id'], script: (signal: AbortSignal) => AsyncIterable<ProviderChunk>, ok = true) {
  const inputs: ProviderInput[] = [];
  const provider: TutorProvider = {
    id,
    available: () => Promise.resolve(ok),
    stream(input, signal) {
      inputs.push(input);
      return script(signal);
    },
  };
  return { provider, inputs };
}

let server: Server | null = null;
afterEach(() => {
  server?.close();
  server = null;
});

async function start(providers: TutorProvider[], extra: { idleMs?: number; maxMs?: number } = {}) {
  const lines: string[] = [];
  let port = 0;
  const handler = createTutorHandler({ providers, model: 'claude-opus-5-5', port: () => port, log: (l) => lines.push(l), ...extra });
  server = createServer((req, res) => {
    void handler(req, res, () => {
      res.writeHead(404).end('next');
    });
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${String(port)}`;
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}/__mllab/tutor/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base, ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  return { base, lines, post };
}

function events(text: string): TutorEvent[] {
  return text
    .split('\n\n')
    .map((block) => block.split('\n').find((l) => l.startsWith('data: ')))
    .flatMap((l) => (l ? [JSON.parse(l.slice(6)) as TutorEvent] : []));
}

describe('rotas do tutor', () => {
  it('status diz quais provedores respondem, sem a chave', async () => {
    const { base } = await start([fakeProvider('subscription'), scripted('api', async function* () {}, false).provider]);
    const r = await fetch(`${base}/__mllab/tutor/status`, { headers: { 'Sec-Fetch-Site': 'same-origin' } });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.json()).toEqual({ subscription: true, api: false, model: 'claude-opus-5-5' });
  });

  it('status de outro site é recusado e logado', async () => {
    const { base, lines } = await start([fakeProvider('api')]);
    const r = await fetch(`${base}/__mllab/tutor/status`, { headers: { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' } });
    expect(r.status).toBe(403);
    expect(lines.some((l) => l.includes('recusado') && l.includes('origem não permitida'))).toBe(true);
  });

  it('outras rotas passam adiante; rota desconhecida do tutor é 404', async () => {
    const { base } = await start([]);
    expect(await (await fetch(`${base}/index.html`)).text()).toBe('next');
    expect((await fetch(`${base}/__mllab/tutor/nada`, { headers: { 'Sec-Fetch-Site': 'same-origin' } })).status).toBe(404);
  });

  it('chat: eventos em ordem, contexto no turno e log sem conteúdo', async () => {
    const s = scripted('api', async function* () {
      yield { type: 'heartbeat' };
      yield { type: 'delta', text: 'Para ' };
      yield { type: 'delta', text: 'não cancelar.' };
      yield { type: 'usage', inputTokens: 9, outputTokens: 4 };
    });
    const { post, lines } = await start([s.provider]);
    const r = await post({ ...valid, history: [{ role: 'user', text: 'oi' }, { role: 'tutor', text: 'olá' }] });
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    expect(events(await r.text())).toEqual([
      { type: 'start' },
      { type: 'delta', text: 'Para ' },
      { type: 'delta', text: 'não cancelar.' },
      { type: 'done', interrupted: false },
    ]);
    expect(s.inputs[0]?.message).toContain('<pergunta>\nPor que ao quadrado?');
    expect(s.inputs[0]?.history).toHaveLength(2);
    expect(s.inputs[0]?.system).toContain('tutor do MLLab');
    const log = lines.find((l) => l.includes('tutor provedor=api')) ?? '';
    expect(log).toContain('status=ok');
    expect(log).toContain('in=9 out=4');
    expect(log).not.toContain('quadrado');
  });

  it('erro do provedor vira evento error', async () => {
    const s = scripted('api', async function* () {
      yield { type: 'error', code: 'rate_limit' };
    });
    const { post } = await start([s.provider]);
    expect(events(await (await post(valid)).text())).toEqual([
      { type: 'start' },
      { type: 'error', code: 'rate_limit' },
      { type: 'done', interrupted: false },
    ]);
  });

  it('provedor que lança vira unknown sem derrubar o servidor', async () => {
    const s = scripted('api', async function* () {
      yield { type: 'delta', text: 'a' };
      throw new Error('boom');
    });
    const { post } = await start([s.provider]);
    expect(events(await (await post(valid)).text()).slice(-2)).toEqual([
      { type: 'error', code: 'unknown' },
      { type: 'done', interrupted: true },
    ]);
  });

  it('recusas antes do stream: origem, content-type, JSON, provedor', async () => {
    const off = scripted('subscription', async function* () {}, false);
    const { post } = await start([fakeProvider('api', 0), off.provider]);
    expect((await post(valid, { Origin: 'https://evil.example' })).status).toBe(403);
    expect((await post(valid, { 'Content-Type': 'text/plain' })).status).toBe(415);
    expect((await post('{quebrado')).status).toBe(400);
    const missing = await post({ ...valid, provider: 'subscription' });
    expect(missing.status).toBe(409);
    expect(await missing.json()).toEqual({ error: 'provedor indisponível' });
    expect((await post('x'.repeat(LIMITS.body + 10))).status).toBe(413);
  });

  it('uma resposta por vez por provedor (409)', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const s = scripted('api', async function* () {
      yield { type: 'delta', text: 'a' };
      await gate;
    });
    const { post } = await start([s.provider]);
    const first = await post(valid);
    const reader = first.body?.getReader();
    await reader?.read();
    expect((await post(valid)).status).toBe(409);
    release();
    while (reader && !(await reader.read()).done);
  });

  it('corta a resposta no limite', async () => {
    const s = scripted('api', async function* () {
      yield { type: 'delta', text: 'x'.repeat(LIMITS.reply - 2) };
      yield { type: 'delta', text: 'yyyy' };
      yield { type: 'delta', text: 'nunca' };
    });
    const { post } = await start([s.provider]);
    const ev = events(await (await post(valid)).text());
    const text = ev.flatMap((e) => (e.type === 'delta' ? [e.text] : [])).join('');
    expect(text).toHaveLength(LIMITS.reply);
    expect(text.endsWith('yy')).toBe(true);
    expect(ev.at(-1)).toEqual({ type: 'done', interrupted: true });
  });

  it('inatividade vira timeout e aborta o provedor', async () => {
    let aborted = false;
    const s = scripted('api', (signal) =>
      (async function* () {
        await new Promise<void>((resolve) =>
          signal.addEventListener('abort', () => {
            aborted = true;
            resolve();
          }),
        );
        yield* [];
      })(),
    );
    const { post, lines } = await start([s.provider], { idleMs: 50 });
    expect(events(await (await post(valid)).text()).slice(-2)).toEqual([
      { type: 'error', code: 'timeout' },
      { type: 'done', interrupted: true },
    ]);
    expect(aborted).toBe(true);
    expect(lines.some((l) => l.includes('status=timeout'))).toBe(true);
  });

  it('fechar a conexão aborta o provedor', async () => {
    let aborted: () => void = () => {};
    const wasAborted = new Promise<void>((r) => (aborted = r));
    const s = scripted('api', (signal) =>
      (async function* () {
        yield { type: 'delta', text: 'a' } satisfies ProviderChunk;
        await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()));
        aborted();
      })(),
    );
    const { base } = await start([s.provider]);
    const ctrl = new AbortController();
    const res = await fetch(`${base}/__mllab/tutor/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify(valid),
      signal: ctrl.signal,
    });
    await res.body?.getReader().read();
    ctrl.abort();
    await wasAborted;
  });

  it('quem desiste antes do stream não dispara o provedor', async () => {
    let calls = 0;
    let release: (v: boolean) => void = () => {};
    const slow: TutorProvider = {
      id: 'api',
      // available() demora: a conexão cai nesse meio-tempo.
      available: () => new Promise<boolean>((r) => (release = r)),
      stream: async function* () {
        calls += 1;
        yield { type: 'delta', text: 'a' };
      },
    };
    const { base, lines } = await start([slow]);
    const ctrl = new AbortController();
    const pending = fetch(`${base}/__mllab/tutor/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify(valid),
      signal: ctrl.signal,
    }).catch(() => null);
    await new Promise((r) => setTimeout(r, 50));
    ctrl.abort();
    await pending;
    await new Promise((r) => setTimeout(r, 50));
    release(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
    expect(lines.some((l) => l.includes('tutor provedor='))).toBe(false);
  });

  it('teto total: só sinais de vida não seguram a vaga para sempre', async () => {
    const s = scripted('api', (signal) =>
      (async function* () {
        while (!signal.aborted) {
          await new Promise((r) => setTimeout(r, 10));
          yield { type: 'heartbeat' } satisfies ProviderChunk;
        }
      })(),
    );
    const { post } = await start([s.provider], { idleMs: 1000, maxMs: 80 });
    expect(events(await (await post(valid)).text()).slice(-2)).toEqual([
      { type: 'error', code: 'timeout' },
      { type: 'done', interrupted: true },
    ]);
  });
});
