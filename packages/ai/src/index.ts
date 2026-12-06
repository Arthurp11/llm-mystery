/**
 * @mystery/ai — a "inteligência" do jogo: prompts versionados, schemas de
 * structured output e adapters de port que usam LLM.
 *
 * Não faz I/O: fala com o modelo só através do port LlmClient. Quem faz HTTP
 * (Ollama, Claude) é a infraestrutura. Por isso tudo aqui é testável sem rede.
 */
export * from './llm-client.js';
export * from './suspect-reply.js';
export * from './partial-json.js';
export * from './prompts/index.js';
export * from './npc-defaults.js';
export * from './llm-suspect-dialogue.js';
export * from './chained-suspect-dialogue.js';
export * from './prompts/chained/index.js';
export * from './rag/index.js';
