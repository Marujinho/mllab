import { PGlite } from '@electric-sql/pglite';
import { Kysely } from 'kysely';
import { PGliteDialect } from 'kysely-pglite-dialect';
import { migrate } from './migrate';
import type { Database } from './schema';

/** Só para testes: um Postgres em memória (PGlite) já migrado. */
export async function testDb(): Promise<{ db: Kysely<Database>; pg: PGlite }> {
  const pg = new PGlite();
  const db = new Kysely<Database>({ dialect: new PGliteDialect(pg) });
  await migrate(db);
  return { db, pg };
}

/** Insere um usuário direto na tabela do Better Auth (testes do repositório). */
export async function insertUser(pg: PGlite, id: string): Promise<void> {
  await pg.query(
    `insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values ($1, $1, $1 || '@x.com', true, now(), now())`,
    [id],
  );
}
