/**
 * @mystery/infrastructure — ADAPTERS que implementam os ports da aplicação.
 * Hoje: memória. Próximas fases: Postgres/pgvector, Ollama, Claude.
 */
export * from './persistence/in-memory-investigation-repository.js';
export * from './persistence/in-memory-mystery-case-repository.js';
export * from './persistence/uuid-id-generator.js';
export * from './dialogue/scripted-suspect-dialogue.js';
export * from './content/index.js';
