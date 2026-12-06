/**
 * Aplica as migrações pendentes no banco do DATABASE_URL.
 *
 *   pnpm db:up        (sobe o Postgres)
 *   pnpm db:migrate
 */
import { existsSync } from 'node:fs';
import { createDatabase, runMigrations } from '@mystery/infrastructure';
import { loadConfig } from '../config.js';

const rootEnv = new URL('../../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const config = loadConfig(process.env);

const db = createDatabase({ url: config.DATABASE_URL });
try {
  const ran = await runMigrations(db);
  console.log(
    ran.length ? `Aplicadas: ${ran.join(', ')}` : 'Nada a aplicar: o banco já está atualizado.',
  );
} finally {
  await db.end();
}
