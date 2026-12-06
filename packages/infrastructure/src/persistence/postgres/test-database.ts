import { randomUUID } from 'node:crypto';
import { createDatabase, type Database } from './database.js';
import { runMigrations } from './migrate.js';

/**
 * Testes de INTEGRAÇÃO precisam de um Postgres de verdade (o do docker compose
 * localmente, um "service" no CI). Sem `TEST_DATABASE_URL`, eles são pulados.
 */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/**
 * Um schema descartável por arquivo de teste: as tabelas são criadas do zero,
 * pelas migrações de verdade, e apagadas no fim. Nunca toca nos dados do jogo.
 */
export async function createTestDatabase(): Promise<{ db: Database; drop: () => Promise<void> }> {
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  const admin = createDatabase({ url: TEST_DATABASE_URL! });
  await admin.unsafe(`CREATE SCHEMA ${schema}`);
  const db = createDatabase({ url: TEST_DATABASE_URL!, schema });
  await runMigrations(db);
  return {
    db,
    drop: async () => {
      await db.end();
      await admin.unsafe(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    },
  };
}
