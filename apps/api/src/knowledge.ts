import { QWEN3_QUERY_INSTRUCTION, qwen3Query } from '@mystery/ai';
import {
  createDatabase,
  OllamaEmbedder,
  PgKnowledgeBase,
  type Database,
  type PgKnowledgeBaseOptions,
} from '@mystery/infrastructure';
import type { Config } from './config.js';

type KnowledgeConfig = Pick<Config, 'OLLAMA_BASE_URL' | 'EMBEDDING_MODEL' | 'DATABASE_URL'>;

/** O embedder configurado (usado pelo jogo e pelos scripts de ingestão e eval). */
export function createEmbedder(
  config: KnowledgeConfig,
  options: { queryInstruction?: boolean } = {},
) {
  const useInstruction =
    (options.queryInstruction ?? true) && config.EMBEDDING_MODEL.startsWith('qwen3-embedding');
  return new OllamaEmbedder({
    baseUrl: config.OLLAMA_BASE_URL,
    model: config.EMBEDDING_MODEL,
    // Embeddings são rápidos (~30 ms por pergunta). O limite folgado é para a
    // 1ª vez, quando o Ollama ainda carrega o modelo na memória.
    timeoutMs: 15_000,
    // A instrução de pergunta é específica da família qwen3-embedding.
    formatQuery: useInstruction ? qwen3Query(QWEN3_QUERY_INSTRUCTION) : undefined,
  });
}

/** Banco + embedder + busca. Quem cria é dono do `db` e deve fechá-lo (`db.end()`). */
export function createKnowledgeBase(
  config: KnowledgeConfig,
  options: PgKnowledgeBaseOptions = {},
): { db: Database; knowledge: PgKnowledgeBase } {
  const db = createDatabase({ url: config.DATABASE_URL });
  return { db, knowledge: new PgKnowledgeBase(db, createEmbedder(config), options) };
}
