import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { checkCaller, checkMethod, clean, logRefusal, readJsonBody, Refusal, type CallerRequest } from './guard';

const PORT = 5174;

function req(over: Partial<CallerRequest> & { headers?: CallerRequest['headers'] } = {}): CallerRequest {
  return {
    method: 'GET',
    url: '/__mllab/tutor/status',
    socket: { remoteAddress: '127.0.0.1' },
    ...over,
    headers: { host: `127.0.0.1:${PORT}`, 'sec-fetch-site': 'same-origin', ...over.headers },
  };
}

function refusalOf(fn: () => unknown): Refusal {
  try {
    fn();
  } catch (e) {
    if (e instanceof Refusal) return e;
    throw e;
  }
  throw new Error('não recusou');
}

describe('checkCaller', () => {
  it('aceita GET do próprio app', () => {
    expect(() => checkCaller(req(), PORT)).not.toThrow();
    expect(() => checkCaller(req({ headers: { host: `localhost:${PORT}` } }), PORT)).not.toThrow();
  });

  it('recusa quem não está no loopback', () => {
    expect(refusalOf(() => checkCaller(req({ socket: { remoteAddress: '192.168.0.10' } }), PORT)).status).toBe(403);
    expect(refusalOf(() => checkCaller(req({ socket: {} }), PORT)).status).toBe(403);
  });

  it('recusa Host de outro nome ou porta (DNS rebinding)', () => {
    expect(refusalOf(() => checkCaller(req({ headers: { host: 'evil.example:5174' } }), PORT)).reason).toBe(
      'host não permitido',
    );
    expect(refusalOf(() => checkCaller(req({ headers: { host: '127.0.0.1:9999' } }), PORT)).status).toBe(403);
  });

  it('recusa GET de outro site', () => {
    const r = req({ headers: { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' } });
    expect(refusalOf(() => checkCaller(r, PORT)).reason).toBe('origem não permitida');
  });

  it('POST precisa do Origin do app (CSRF)', () => {
    const post = (origin?: string) =>
      req({ method: 'POST', headers: { 'sec-fetch-site': 'same-origin', ...(origin ? { origin } : {}) } });
    expect(refusalOf(() => checkCaller(post(), PORT)).status).toBe(403);
    expect(refusalOf(() => checkCaller(post('https://evil.example'), PORT)).status).toBe(403);
    expect(refusalOf(() => checkCaller(post(`http://127.0.0.1:4174`), PORT)).status).toBe(403);
    expect(() => checkCaller(post(`http://127.0.0.1:${PORT}`), PORT)).not.toThrow();
  });
});

describe('checkMethod', () => {
  it('aceita só os métodos listados', () => {
    expect(() => checkMethod(req(), 'GET')).not.toThrow();
    expect(refusalOf(() => checkMethod(req({ method: 'DELETE' }), 'GET', 'POST')).status).toBe(405);
  });
});

describe('readJsonBody', () => {
  const body = (text: string, headers: Record<string, string> = { 'content-type': 'application/json' }) =>
    Object.assign(Readable.from([Buffer.from(text)]), { headers });

  it('lê o corpo JSON', async () => {
    await expect(readJsonBody(body('{"a":1}'), 100)).resolves.toBe('{"a":1}');
    await expect(readJsonBody(body('{}', { 'content-type': 'application/json; charset=utf-8' }), 100)).resolves.toBe('{}');
  });

  it('recusa outro content-type (415)', async () => {
    await expect(readJsonBody(body('{}', { 'content-type': 'text/plain' }), 100)).rejects.toMatchObject({ status: 415 });
    await expect(readJsonBody(body('{}', {}), 100)).rejects.toMatchObject({ status: 415 });
  });

  it('recusa corpo acima do limite, declarado ou real (413)', async () => {
    const declared = body('{}', { 'content-type': 'application/json', 'content-length': '5000' });
    await expect(readJsonBody(declared, 1024)).rejects.toMatchObject({ status: 413 });
    await expect(readJsonBody(body('x'.repeat(2000)), 1024)).rejects.toMatchObject({ status: 413 });
  });
});

describe('log', () => {
  it('limpa caracteres de controle e não inclui o corpo', () => {
    expect(clean('a\nb\u0000c')).toBe('a?b?c');
    expect(clean(undefined)).toBe('-');
    const lines: string[] = [];
    logRefusal(req({ url: '/x\n' }), new Refusal(403, 'host não permitido'), (l) => lines.push(l));
    expect(lines).toEqual([
      `[mllab] recusado GET /x? origem=- host=127.0.0.1:${PORT} motivo=host não permitido`,
    ]);
  });
});
