/**
 * INGESTÃO: lê as fichas de lore (.md), divide em chunks, gera os embeddings
 * e grava no Postgres. Rodar de novo só reprocessa o que mudou.
 *
 *   pnpm db:up && pnpm ingest
 */
import {
  ingestKnowledge,
  loadLoreChunks,
  NORSE_LORE,
  runMigrations,
} from '@mystery/infrastructure';
import { knowledgeSetup } from './knowledge-setup.js';

const { db, embedder, knowledge } = knowledgeSetup();
try {
  await runMigrations(db);
  const chunks = await loadLoreChunks(NORSE_LORE.dir, NORSE_LORE.prefix);
  const started = Date.now();
  const report = await ingestKnowledge({ chunks, embedder, store: knowledge });
  console.log(
    `${chunks.length} chunks | ${report.embedded} (re)calculados, ${report.unchanged} sem mudança, ` +
      `${report.removed} apagados | modelo ${embedder.model} | ${Date.now() - started} ms`,
  );
} finally {
  await db.end();
}
