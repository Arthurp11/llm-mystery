/**
 * @mystery/infrastructure — ADAPTERS que implementam os ports da aplicação.
 * Hoje: memória e Ollama. Próximas fases: Postgres/pgvector, Claude.
 */
export * from './persistence/in-memory-investigation-repository.js';
export * from './persistence/in-memory-mystery-case-repository.js';
export * from './persistence/uuid-id-generator.js';
export * from './dialogue/scripted-suspect-dialogue.js';
export * from './dialogue/fallback-suspect-dialogue.js';
export * from './llm/ollama-client.js';
export * from './content/index.js';
