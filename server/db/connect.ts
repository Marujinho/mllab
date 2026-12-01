import { Pool } from '@neondatabase/serverless';
import { Kysely, PostgresDialect, type PostgresPool } from 'kysely';
import type { Database } from './schema.js';

/** Conexão com o Postgres do Neon. Sem TLS exigido na URL, não conecta (A04). */
export function connectNeon(url: string): Kysely<Database> {
  if (!/[?&]sslmode=(require|verify-full)(&|$)/.test(url))
    throw new Error('DATABASE_URL precisa de sslmode=require');
  const pool = new Pool({ connectionString: url });
  // Conexão ociosa derrubada (Neon suspende, instância congela): sem este ouvinte o Node trata o
  // 'error' do pool como exceção não capturada e o processo cai. Só o tipo do erro vai para o log.
  pool.on('error', (err: Error) => console.warn(`[mllab] pool do banco: ${err.name}`));
  // O Pool do Neon tem sobrecargas de connect() (callback e promessa); o Kysely usa só a promessa.
  const adapter: PostgresPool = {
    connect: () => pool.connect(),
    end: () => pool.end(),
    options: pool.options,
  };
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool: adapter }) });
}
