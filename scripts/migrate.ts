/**
 * Cria as tabelas no banco de DATABASE_URL: `pnpm db:migrate` (lê .env.local se existir).
 * Rode antes do primeiro deploy e depois de atualizar o better-auth.
 */
import { connectNeon } from '../server/db/connect';
import { migrate } from '../server/db/migrate';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL não definida. Copie .env.example para .env.local e preencha.');
  process.exit(1);
}
const db = connectNeon(url);
try {
  await migrate(db);
  console.log('Migrações aplicadas.');
} finally {
  await db.destroy();
}
