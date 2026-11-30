import { describe, expect, it } from 'vitest';
import { fetchStatus, sseParser, streamChat, TutorHttpError } from './api';
import type { ChatRequest, TutorEvent } from './protocol';

describe('sseParser', () => {
  it('junta eventos partidos entre pedaços', () => {
    const parse = sseParser();
    expect(parse('event: start\ndata: {"type":"st')).toEqual([]);
    expect(parse('art"}\n\nevent: delta\ndata: {"type":"delta","text":"Oi"}\n\n')).toEqual([
      { type: 'start' },
      { type: 'delta', text: 'Oi' },
    ]);
  });

  it('ignora lixo e normaliza erros desconhecidos', () => {
    const parse = sseParser();
    expect(parse('data: não-json\n\ndata: {"type":"outro"}\n\n: comentário\n\n')).toEqual([]);
    expect(parse('data: {"type":"error","code":"xyz"}\r\n\r\ndata: {"type":"done","interrupted":true}\n\n')).toEqual([
      { type: 'error', code: 'unknown' },
      { type: 'done', interrupted: true },
    ]);
    expect(parse('data: {"type":"delta"}\n\n')).toEqual([]);
  });
});

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('fetchStatus', () => {
  it('lê o status; sem servidor ou formato errado → null', async () => {
    expect(await fetchStatus(() => json({ subscription: true, api: false, model: 'm' }))).toEqual({
      subscription: true,
      api: false,
      model: 'm',
    });
    expect(await fetchStatus(() => json({}, 404))).toBeNull();
    expect(await fetchStatus(() => json({ subscription: 'sim' }))).toBeNull();
    expect(await fetchStatus(() => Promise.resolve(new Response('<html>', { status: 200 })))).toBeNull();
    expect(await fetchStatus(() => Promise.reject(new TypeError('rede')))).toBeNull();
  });
});

const req: ChatRequest = {
  provider: 'api',
  message: 'oi',
  context: { module: 'm', lesson: 'l', step: 0, stepTitle: 's', stepText: '', code: '', output: '' },
  history: [],
};

describe('streamChat', () => {
  it('entrega os eventos do stream', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        const enc = new TextEncoder();
        c.enqueue(enc.encode('data: {"type":"start"}\n\ndata: {"type":"del'));
        c.enqueue(enc.encode('ta","text":"Olá"}\n\ndata: {"type":"done","interrupted":false}\n\n'));
        c.close();
      },
    });
    let sent: RequestInit | undefined;
    const got: TutorEvent[] = [];
    await streamChat(
      req,
      (e) => got.push(e),
      new AbortController().signal,
      (_url, init) => {
        sent = init;
        return Promise.resolve(new Response(body, { status: 200 }));
      },
    );
    expect(got).toEqual([{ type: 'start' }, { type: 'delta', text: 'Olá' }, { type: 'done', interrupted: false }]);
    expect(sent?.method).toBe('POST');
    expect(JSON.parse(String(sent?.body))).toEqual(req);
  });

  it('recusa antes do stream vira TutorHttpError com a razão', async () => {
    const err = await streamChat(req, () => {}, new AbortController().signal, () => json({ error: 'provedor indisponível' }, 409)).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(TutorHttpError);
    expect(err).toMatchObject({ status: 409, reason: 'provedor indisponível' });
    const other = await streamChat(req, () => {}, new AbortController().signal, () => Promise.resolve(new Response('x', { status: 500 }))).catch(
      (e: unknown) => e,
    );
    expect(other).toMatchObject({ status: 500, reason: 'erro 500' });
  });
});
