import { readdir, readFile } from 'node:fs/promises';
import type { Database } from './database.js';

/** Pasta com os arquivos `NNN_descricao.sql` deste pacote. */
export const MIGRATIONS_DIR = new URL('../../../migrations/', import.meta.url);

/**
 * MIGRAÇÕES: a estrutura do banco versionada no git, como o código.
 *
 * Cada arquivo roda UMA vez, em ordem, dentro de uma transação: ou aplica
 * inteiro, ou nada (um erro no meio não deixa o banco pela metade). A tabela
 * `schema_migrations` lembra o que já rodou. Um arquivo aplicado nunca é
 * editado: mudanças viram um arquivo novo (002_..., 003_...).
 *
 * Fizemos à mão (são ~30 linhas) para ver o mecanismo; ferramentas como
 * Drizzle Kit ou node-pg-migrate fazem o mesmo com mais recursos.
 */
export async function runMigrations(db: Database, dir: URL = MIGRATIONS_DIR): Promise<string[]> {
  await db`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`;
  const applied = new Set(
    (await db<{ version: string }[]>`SELECT version FROM schema_migrations`).map((r) => r.version),
  );

  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const ran: string[] = [];
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    if (applied.has(version)) continue;
    const ddl = await readFile(new URL(file, dir), 'utf8');
    await db.begin(async (tx) => {
      await tx.unsafe(ddl); // sem parâmetros: aceita vários comandos num texto só
      await tx`INSERT INTO schema_migrations (version) VALUES (${version})`;
    });
    ran.push(version);
  }
  return ran;
}
