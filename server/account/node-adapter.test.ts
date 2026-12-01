import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { Refusal } from '../guard';
import { sendResponse, toRequest } from './node-adapter';

let server: Server | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
});

/** Sobe um servidor Node que repassa cada pedido para `fn`, como o plugin do Vite faz. */
async function serve(fn: (req: Request) => Promise<Response>, limit?: number) {
  server = createServer((req, res) => {
    void toRequest(req, limit)
      .then(fn)
      .then((r) => sendResponse(res, r))
      .catch((e: unknown) => {
        res.writeHead(e instanceof Refusal ? e.status : 500);
        res.end();
      });
  });
  await new Promise<void>((r) => server?.listen(0, '127.0.0.1', r));
  return (server?.address() as AddressInfo).port;
}

function send(
  port: number,
  method: string,
  path: string,
  headers: Record<string, string>,
  body?: string,
) {
  return new Promise<{
    status: number;
    headers: Record<string, string | string[] | undefined>;
    body: string;
  }>((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let b = '';
      res.on('data', (c: Buffer) => (b += c.toString()));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: b }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

describe('node-adapter', () => {
  it('leva método, URL, headers e corpo para a Request', async () => {
    let seen:
      | { method: string; url: string; cookie: string | null; origin: string | null; body: string }
      | undefined;
    const port = await serve(async (req) => {
      seen = {
        method: req.method,
        url: req.url,
        cookie: req.headers.get('cookie'),
        origin: req.headers.get('origin'),
        body: await req.text(),
      };
      return new Response('ok');
    });
    const r = await send(
      port,
      'POST',
      '/api/progress?x=1',
      { cookie: 'a=1', origin: 'http://o', 'content-type': 'application/json' },
      '{"a":1}',
    );
    expect(r.status).toBe(200);
    expect(seen).toEqual({
      method: 'POST',
      url: `http://127.0.0.1:${String(port)}/api/progress?x=1`,
      cookie: 'a=1',
      origin: 'http://o',
      body: '{"a":1}',
    });
  });

  it('preserva vários Set-Cookie, status e headers', async () => {
    const port = await serve(() => {
      const h = new Headers({ 'cache-control': 'no-store' });
      h.append('set-cookie', 'a=1; HttpOnly');
      h.append('set-cookie', 'b=2; HttpOnly');
      return Promise.resolve(new Response('{"x":1}', { status: 201, headers: h }));
    });
    const r = await send(port, 'GET', '/api/x', {});
    expect(r.status).toBe(201);
    expect(r.headers['set-cookie']).toEqual(['a=1; HttpOnly', 'b=2; HttpOnly']);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toBe('{"x":1}');
  });

  it('corpo acima do limite → 413 antes do handler', async () => {
    let called = false;
    const port = await serve(() => {
      called = true;
      return Promise.resolve(new Response('ok'));
    }, 10);
    const r = await send(
      port,
      'POST',
      '/api/x',
      { 'content-type': 'application/json' },
      'x'.repeat(11),
    );
    expect(r.status).toBe(413);
    expect(called).toBe(false);
  });
});
