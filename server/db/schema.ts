import type { ColumnType } from 'kysely';

/** Progresso de uma aula de um usuário (PRD login §11). A união é feita no SQL, em progress-repo. */
export interface LessonProgressTable {
  user_id: string;
  lesson_id: string;
  seen: number[];
  done: boolean;
  challenge: boolean;
  updated_at: ColumnType<Date, Date | string | undefined, Date | string>;
}

/** O mínimo da tabela do Better Auth que este código usa: apagar a conta. */
export interface UserTable {
  id: string;
}

export interface Database {
  lesson_progress: LessonProgressTable;
  user: UserTable;
}
