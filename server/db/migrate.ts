import type { BetterAuthOptions } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { sql, type Kysely } from 'kysely';
import type { Database } from './schema.js';

/** Opções do Better Auth que bastam para as migrações: as tabelas dependem só do banco. */
export const migrationOptions = (db: Kysely<Database>): BetterAuthOptions => ({
  database: { db, type: 'postgres' },
  telemetry: { enabled: false },
});

/**
 * Cria ou atualiza as tabelas do Better Auth (user, session, account, verification) e a de
 * progresso. Pode rodar de novo: só cria o que falta.
 */
export async function migrate(db: Kysely<Database>): Promise<void> {
  const { runMigrations } = await getMigrations(migrationOptions(db));
  await runMigrations();
  await db.schema
    .createTable('lesson_progress')
    .ifNotExists()
    .addColumn('user_id', 'text', (c) => c.notNull().references('user.id').onDelete('cascade'))
    .addColumn('lesson_id', 'text', (c) => c.notNull())
    .addColumn('seen', sql`smallint[]`, (c) => c.notNull().defaultTo(sql`'{}'`))
    .addColumn('done', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('challenge', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('lesson_progress_pk', ['user_id', 'lesson_id'])
    .execute();
}
