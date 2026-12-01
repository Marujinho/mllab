import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Progress } from './protocol';
import { deleteAccountRequest, fetchAccountConfig, resetAccountProgress, startSync } from './sync';

type Call = { url: string; method: string; body: unknown };

/** Um "servidor" falso que une como o de verdade, com falhas programáveis. */
function fakeServer() {
  let account: Progress = {};
  const calls: Call[] = [];
  const failures: Array<'network' | 500 | 401> = [];
  const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url: String(input), method: init?.method ?? 'GET', body });
    const f = failures.shift();
    if (f === 'network') throw new TypeError('Failed to fetch');
    if (f) return new Response('{}', { status: f });
    const sent = body as Progress;
    for (const [id, p] of Object.entries(sent)) {
      const cur = account[id];
      account[id] = {
        seen: [...new Set([...(cur?.seen ?? []), ...p.seen])].sort((a, b) => a - b),
        done: (cur?.done ?? false) || p.done,
        ...((cur?.challenge ?? false) || p.challenge ? { challenge: true } : {}),
      };
    }
    return Response.json(account);
  });
  return {
    fetch: fetchFn as unknown as typeof fetch,
    calls,
    failures,
    get account() {
      return account;
    },
    set account(p: Progress) {
      account = p;
    },
  };
}

/** O store local falso: como src/progress.ts, avisa a cada troca. */
function fakeLocal(initial: Progress) {
  let p = initial;
  const subs = new Set<() => void>();
  return {
    getLocal: () => p,
    replace: (next: Progress) => {
      p = next;
      subs.forEach((f) => f());
    },
    change: (next: Progress) => {
      p = next;
      subs.forEach((f) => f());
    },
    onChange: (fn: () => void) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('startSync', () => {
  it('no login, junta o local com a conta e a tela mostra a união (FR-5, G2)', async () => {
    const server = fakeServer();
    server.account = { knn: { seen: [0], done: true } };
    const local = fakeLocal({ pca: { seen: [1], done: true } });
    const s = startSync({ fetch: server.fetch, ...local });
    await s.flush();
    expect(server.calls[0]).toMatchObject({
      url: '/api/progress',
      method: 'POST',
      body: { pca: { seen: [1], done: true } },
    });
    expect(local.getLocal()).toEqual({
      knn: { seen: [0], done: true },
      pca: { seen: [1], done: true },
    });
    s.stop();
  });

  it('mudanças locais vão num POST só, depois do debounce (NFR-1)', async () => {
    const server = fakeServer();
    const local = fakeLocal({});
    const s = startSync({ fetch: server.fetch, ...local, debounceMs: 800 });
    await s.flush();
    local.change({ pca: { seen: [0], done: false } });
    local.change({ pca: { seen: [0, 1], done: false } });
    await vi.advanceTimersByTimeAsync(799);
    expect(server.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await s.flush();
    expect(server.calls).toHaveLength(2);
    expect(server.account).toEqual({ pca: { seen: [0, 1], done: false } });
    s.stop();
  });

  it('aplicar a resposta do servidor não dispara outro envio', async () => {
    const server = fakeServer();
    server.account = { knn: { seen: [0], done: true } };
    const local = fakeLocal({});
    const s = startSync({ fetch: server.fetch, ...local });
    await s.flush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(server.calls).toHaveLength(1);
    s.stop();
  });

  it('sem rede ou com erro 500 o local fica e vai no próximo envio (FR-14, A10)', async () => {
    const server = fakeServer();
    server.failures.push('network', 500);
    const local = fakeLocal({ pca: { seen: [0], done: true } });
    const s = startSync({ fetch: server.fetch, ...local });
    await s.flush();
    expect(local.getLocal()).toEqual({ pca: { seen: [0], done: true } });
    local.change({ pca: { seen: [0, 1], done: true } });
    await vi.advanceTimersByTimeAsync(800);
    await s.flush();
    expect(local.getLocal()).toEqual({ pca: { seen: [0, 1], done: true } });
    local.change({ pca: { seen: [0, 1, 2], done: true } });
    await vi.advanceTimersByTimeAsync(800);
    await s.flush();
    expect(server.account).toEqual({ pca: { seen: [0, 1, 2], done: true } });
    s.stop();
  });

  it('o que muda durante o envio não se perde', async () => {
    const server = fakeServer();
    const local = fakeLocal({ pca: { seen: [0], done: false } });
    const s = startSync({ fetch: server.fetch, ...local });
    local.change({ pca: { seen: [0], done: false }, knn: { seen: [2], done: true } });
    await s.flush();
    expect(local.getLocal()).toMatchObject({ knn: { seen: [2], done: true } });
    await vi.advanceTimersByTimeAsync(800);
    await s.flush();
    expect(server.account).toMatchObject({ knn: { seen: [2], done: true } });
    s.stop();
  });

  it('dados antigos do navegador não travam o envio (aula removida é descartada)', async () => {
    const server = fakeServer();
    const local = fakeLocal({
      'aula-removida': { seen: [0], done: true },
      pca: { seen: [0, 9], done: false },
    });
    const s = startSync({ fetch: server.fetch, ...local });
    await s.flush();
    expect(server.calls[0]?.body).toEqual({ pca: { seen: [0], done: false } });
    s.stop();
  });

  it('401: para de sincronizar e avisa (sessão expirada ou conta apagada)', async () => {
    const server = fakeServer();
    server.failures.push(401);
    const local = fakeLocal({ pca: { seen: [0], done: false } });
    const onUnauthorized = vi.fn();
    const s = startSync({ fetch: server.fetch, ...local, onUnauthorized });
    await s.flush();
    expect(onUnauthorized).toHaveBeenCalledOnce();
    local.change({ pca: { seen: [0, 1], done: false } });
    await vi.advanceTimersByTimeAsync(5000);
    expect(server.calls).toHaveLength(1);
  });

  it('stop espera o envio em andamento e não aplica a resposta dele (zerar logado)', async () => {
    let release: (r: Response) => void = () => undefined;
    const slow = (() => new Promise<Response>((r) => (release = r))) as unknown as typeof fetch;
    const local = fakeLocal({ pca: { seen: [0], done: true } });
    const s = startSync({ fetch: slow, ...local });
    let stopped = false;
    const p = s.stop().then(() => (stopped = true));
    await Promise.resolve();
    expect(stopped).toBe(false);
    local.change({});
    release(Response.json({ pca: { seen: [0, 1], done: true } }));
    await p;
    expect(stopped).toBe(true);
    expect(local.getLocal()).toEqual({});
  });

  it('depois de stop, nada mais é enviado', async () => {
    const server = fakeServer();
    const local = fakeLocal({});
    const s = startSync({ fetch: server.fetch, ...local });
    await s.flush();
    s.stop();
    local.change({ pca: { seen: [0], done: false } });
    await vi.advanceTimersByTimeAsync(5000);
    expect(server.calls).toHaveLength(1);
  });
});

describe('fetchAccountConfig', () => {
  const reply = (r: Response | Error) =>
    (() =>
      r instanceof Error ? Promise.reject(r) : Promise.resolve(r)) as unknown as typeof fetch;

  it('só um JSON { login: true } liga o login (FR-13)', async () => {
    expect(await fetchAccountConfig(reply(Response.json({ login: true })))).toBe(true);
    expect(await fetchAccountConfig(reply(Response.json({ login: false })))).toBe(false);
    expect(await fetchAccountConfig(reply(new Response('nope', { status: 404 })))).toBe(false);
    expect(
      await fetchAccountConfig(
        reply(new Response('<html>', { headers: { 'content-type': 'text/html' } })),
      ),
    ).toBe(false);
    expect(await fetchAccountConfig(reply(new TypeError('offline')))).toBe(false);
  });
});

describe('resetAccountProgress e deleteAccountRequest', () => {
  it('true só com sucesso do servidor', async () => {
    const ok = (() =>
      Promise.resolve(new Response(null, { status: 204 }))) as unknown as typeof fetch;
    const fail = (() =>
      Promise.resolve(new Response('{}', { status: 503 }))) as unknown as typeof fetch;
    const offline = (() => Promise.reject(new TypeError('x'))) as unknown as typeof fetch;
    expect(await resetAccountProgress(ok)).toBe(true);
    expect(await resetAccountProgress(fail)).toBe(false);
    expect(await resetAccountProgress(offline)).toBe(false);
    const stale = (() =>
      Promise.resolve(new Response('{}', { status: 403 }))) as unknown as typeof fetch;
    expect(await deleteAccountRequest(ok)).toBe('ok');
    expect(await deleteAccountRequest(stale)).toBe('stale');
    expect(await deleteAccountRequest(fail)).toBe('error');
    expect(await deleteAccountRequest(offline)).toBe('error');
  });

  it('apagar a conta manda { confirm: true }', async () => {
    const seen: RequestInit[] = [];
    const spy = ((_: unknown, init: RequestInit) => {
      seen.push(init);
      return Promise.resolve(new Response(null, { status: 204 }));
    }) as unknown as typeof fetch;
    await deleteAccountRequest(spy);
    expect(seen[0]).toMatchObject({ method: 'DELETE', body: '{"confirm":true}' });
  });
});
