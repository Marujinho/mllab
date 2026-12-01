import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import { accountEnabled, buildAccountApp, restoreApiPath } from './app';
import { accountMiddleware } from './plugin';

const ENV = {
  DATABASE_URL: 'postgres://u:p@h/db?sslmode=require',
  BETTER_AUTH_SECRET: 's'.repeat(32),
  BETTER_AUTH_URL: 'http://127.0.0.1:5174',
  GOOGLE_CLIENT_ID: 'g',
  GOOGLE_CLIENT_SECRET: 's',
};

describe('buildAccountApp', () => {
  it('sem ambiente: toda rota 404 e nenhum banco aberto (FR-13)', async () => {
    let connected = false;
    const app = buildAccountApp({}, () => {
      connected = true;
      throw new Error('não deveria conectar');
    });
    for (const path of ['/api/config', '/api/progress', '/api/auth/get-session'])
      expect((await app(new Request(`http://127.0.0.1:5174${path}`))).status, path).toBe(404);
    expect(connected).toBe(false);
    expect(accountEnabled({})).toBe(false);
    expect(accountEnabled(ENV)).toBe(true);
  });

  it('ambiente inseguro não sobe (A04)', () => {
    expect(() => buildAccountApp({ ...ENV, BETTER_AUTH_SECRET: 'curto' })).toThrow(/32/);
    expect(() => buildAccountApp({ ...ENV, DATABASE_URL: 'postgres://u:p@h/db' })).toThrow(
      /sslmode/,
    );
  });
});

describe('accountMiddleware', () => {
  it('sem ambiente não existe; com ambiente, deixa passar o que não é /api', () => {
    expect(accountMiddleware({})).toBeNull();
    const mw = accountMiddleware(ENV);
    expect(mw).not.toBeNull();
    let passed = false;
    mw?.({ url: '/__mllab/tutor/status' } as IncomingMessage, {} as ServerResponse, () => {
      passed = true;
    });
    expect(passed).toBe(true);
  });
});

describe('restoreApiPath', () => {
  const path = (url: string) => {
    const u = new URL(restoreApiPath(new Request(url)).url);
    return u.pathname + u.search;
  };

  it('devolve o caminho original reescrito pela Vercel, mantendo a query', () => {
    expect(path('https://m.example/api?route=progress')).toBe('/api/progress');
    expect(path('https://m.example/api?route=auth/callback/google&code=c&state=s')).toBe(
      '/api/auth/callback/google?code=c&state=s',
    );
    expect(path('https://m.example/api?route=')).toBe('/api/');
  });

  it('se a plataforma já manda o caminho original, só tira o parâmetro', () => {
    expect(path('https://m.example/api/progress?route=progress')).toBe('/api/progress');
    expect(path('https://m.example/api/config')).toBe('/api/config');
  });

  it('preserva método, headers e corpo', async () => {
    const r = restoreApiPath(
      new Request('https://m.example/api?route=progress', {
        method: 'POST',
        headers: { cookie: 'a=1', 'content-type': 'application/json' },
        body: '{"x":1}',
      }),
    );
    expect(r.method).toBe('POST');
    expect(r.headers.get('cookie')).toBe('a=1');
    expect(await r.text()).toBe('{"x":1}');
  });
});
