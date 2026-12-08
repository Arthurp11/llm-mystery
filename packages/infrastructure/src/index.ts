/**
 * @mystery/infrastructure — ADAPTERS que implementam os ports da aplicação.
 * Hoje: memória, Ollama e Postgres/pgvector. Próximas fases: Claude.
 */
export * from './persistence/in-memory-investigation-repository.js';
export * from './persistence/in-memory-mystery-case-repository.js';
export * from './persistence/uuid-id-generator.js';
export * from './random/math-random-source.js';
export * from './persistence/postgres/database.js';
export * from './persistence/postgres/migrate.js';
export * from './dialogue/scripted-suspect-dialogue.js';
export * from './dialogue/fallback-suspect-dialogue.js';
export * from './llm/ollama-client.js';
export * from './llm/ollama-embedder.js';
export * from './knowledge/pg-knowledge-base.js';
export * from './knowledge/fail-soft-knowledge-base.js';
export * from './knowledge/ingest.js';
export * from './knowledge/lore-loader.js';
export * from './observability/jsonl-trace-sink.js';
export * from './content/index.js';
