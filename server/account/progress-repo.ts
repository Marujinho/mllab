import { sql, type Kysely } from 'kysely';
import type { Progress } from '../../src/account/protocol.js';
import type { Database } from '../db/schema.js';

/**
 * Todo SQL do progresso da conta. Toda consulta filtra pelo userId da sessão (A01): ninguém
 * fora daqui lê ou escreve lesson_progress.
 */
export async function getProgress(db: Kysely<Database>, userId: string): Promise<Progress> {
  const rows = await db
    .selectFrom('lesson_progress')
    .select(['lesson_id', 'seen', 'done', 'challenge'])
    .where('user_id', '=', userId)
    .execute();
  const out: Progress = {};
  for (const r of rows)
    out[r.lesson_id] = { seen: r.seen, done: r.done, ...(r.challenge ? { challenge: true } : {}) };
  return out;
}

/**
 * Junta o progresso ao da conta por união (FR-5, FR-7): passos vistos somam, aula concluída e
 * desafio resolvido nunca voltam. Cada linha é um upsert atômico, então duas abas ao mesmo
 * tempo não perdem nada (NFR-3). Devolve o progresso da conta depois da junção.
 */
export async function mergeProgress(
  db: Kysely<Database>,
  userId: string,
  progress: Progress,
): Promise<Progress> {
  const rows = Object.entries(progress).map(([lessonId, p]) => ({
    user_id: userId,
    lesson_id: lessonId,
    seen: p.seen,
    done: p.done,
    challenge: p.challenge === true,
  }));
  if (rows.length > 0) {
    await db
      .insertInto('lesson_progress')
      .values(rows)
      .onConflict((oc) =>
        oc.columns(['user_id', 'lesson_id']).doUpdateSet({
          seen: sql<
            number[]
          >`array(select distinct s from unnest(lesson_progress.seen || excluded.seen) as s order by s)`,
          done: sql<boolean>`lesson_progress.done or excluded.done`,
          challenge: sql<boolean>`lesson_progress.challenge or excluded.challenge`,
          updated_at: sql<Date>`now()`,
        }),
      )
      .execute();
  }
  return getProgress(db, userId);
}

/** O "zerar" da conta (FR-8): só as linhas deste usuário. */
export async function clearProgress(db: Kysely<Database>, userId: string): Promise<void> {
  await db.deleteFrom('lesson_progress').where('user_id', '=', userId).execute();
}

/**
 * Apaga a conta (FR-10, LGPD art. 18 VI). Sessões, vínculo com o Google e progresso saem junto
 * pelas chaves estrangeiras ON DELETE CASCADE, no mesmo comando.
 */
export async function deleteUser(db: Kysely<Database>, userId: string): Promise<void> {
  await db.deleteFrom('user').where('id', '=', userId).execute();
}
