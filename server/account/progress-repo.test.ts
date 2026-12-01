import type { PGlite } from '@electric-sql/pglite';
import type { Kysely } from 'kysely';
import { beforeEach, describe, expect, it } from 'vitest';
import { connectNeon } from '../db/connect';
import { migrate } from '../db/migrate';
import type { Database } from '../db/schema';
import { insertUser, testDb } from '../db/test-db';
import { clearProgress, deleteUser, getProgress, mergeProgress } from './progress-repo';

let db: Kysely<Database>;
let pg: PGlite;

beforeEach(async () => {
  ({ db, pg } = await testDb());
  await insertUser(pg, 'a');
  await insertUser(pg, 'b');
});

const count = async (table: string, col: string, id: string) =>
  (await pg.query<{ n: number }>(`select count(*)::int as n from ${table} where ${col} = $1`, [id]))
    .rows[0]?.n;

describe('progress-repo', () => {
  it('conta nova começa vazia', async () => {
    expect(await getProgress(db, 'a')).toEqual({});
    expect(await mergeProgress(db, 'a', {})).toEqual({});
  });

  it('cria e une por aula (FR-5)', async () => {
    await mergeProgress(db, 'a', { pca: { seen: [0, 2], done: false } });
    const got = await mergeProgress(db, 'a', {
      pca: { seen: [1, 2], done: true },
      knn: { seen: [0], done: false, challenge: true },
    });
    expect(got).toEqual({
      pca: { seen: [0, 1, 2], done: true },
      knn: { seen: [0], done: false, challenge: true },
    });
  });

  it('só avança: concluída e desafio não voltam, passo visto não some (FR-7)', async () => {
    await mergeProgress(db, 'a', { pca: { seen: [0, 1, 4], done: true, challenge: true } });
    const got = await mergeProgress(db, 'a', { pca: { seen: [], done: false } });
    expect(got).toEqual({ pca: { seen: [0, 1, 4], done: true, challenge: true } });
  });

  it('duas gravações ao mesmo tempo não perdem nada (NFR-3)', async () => {
    await Promise.all([
      mergeProgress(db, 'a', { pca: { seen: [0], done: false } }),
      mergeProgress(db, 'a', { pca: { seen: [3], done: true } }),
      mergeProgress(db, 'a', { knn: { seen: [1], done: false } }),
    ]);
    expect(await getProgress(db, 'a')).toEqual({
      pca: { seen: [0, 3], done: true },
      knn: { seen: [1], done: false },
    });
  });

  it('cada usuário só vê e zera o próprio progresso (A01)', async () => {
    await mergeProgress(db, 'a', { pca: { seen: [0], done: true } });
    await mergeProgress(db, 'b', { knn: { seen: [1], done: false } });
    expect(await getProgress(db, 'a')).toEqual({ pca: { seen: [0], done: true } });
    await clearProgress(db, 'a');
    expect(await getProgress(db, 'a')).toEqual({});
    expect(await getProgress(db, 'b')).toEqual({ knn: { seen: [1], done: false } });
  });

  it('apagar o usuário leva sessões, contas e progresso junto (FR-10, LGPD art. 16)', async () => {
    await mergeProgress(db, 'a', { pca: { seen: [0], done: true } });
    await mergeProgress(db, 'b', { pca: { seen: [0], done: true } });
    await pg.query(
      `insert into session (id, "userId", token, "expiresAt", "createdAt", "updatedAt") values ('s1', 'a', 't1', now() + interval '1 day', now(), now())`,
    );
    await pg.query(
      `insert into account (id, "userId", "accountId", "providerId", "createdAt", "updatedAt") values ('ac1', 'a', 'g-1', 'google', now(), now())`,
    );
    await deleteUser(db, 'a');
    expect(await count('"user"', 'id', 'a')).toBe(0);
    expect(await count('session', '"userId"', 'a')).toBe(0);
    expect(await count('account', '"userId"', 'a')).toBe(0);
    expect(await count('lesson_progress', 'user_id', 'a')).toBe(0);
    expect(await getProgress(db, 'b')).toEqual({ pca: { seen: [0], done: true } });
  });

  it('progresso de usuário inexistente é recusado pelo banco', async () => {
    await expect(
      mergeProgress(db, 'fantasma', { pca: { seen: [0], done: false } }),
    ).rejects.toThrow();
  });

  it('migrar de novo não falha', async () => {
    await expect(migrate(db)).resolves.toBeUndefined();
  });
});

describe('connectNeon', () => {
  it('exige TLS na URL (A04)', () => {
    expect(() => connectNeon('postgres://u:p@h/db')).toThrow(/sslmode/);
    expect(() => connectNeon('postgres://u:p@h/db?sslmode=disable')).toThrow(/sslmode/);
    expect(() => connectNeon('postgres://u:p@h/db?sslmode=prefer')).toThrow(/sslmode/);
    const ok = connectNeon('postgres://u:p@h/db?sslmode=require');
    expect(ok).toBeDefined();
    void ok.destroy();
  });
});
