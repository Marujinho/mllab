import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import { accountEnabled, buildAccountApp } from './app';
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
