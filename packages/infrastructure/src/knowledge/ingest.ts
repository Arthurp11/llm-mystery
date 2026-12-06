import { createHash } from 'node:crypto';
import { embeddingText, type Embedder, type KnowledgeChunk } from '@mystery/ai';
import type { KnowledgeStore } from './pg-knowledge-base.js';

export interface IngestReport {
  readonly embedded: number;
  readonly unchanged: number;
  readonly removed: number;
}

/**
 * INGESTÃO: deixa o banco igual aos arquivos de lore.
 *
 * É IDEMPOTENTE: rodar duas vezes seguidas não muda nada na segunda. O hash
 * de cada chunk (texto + permissões + modelo) diz se ele mudou; só os que
 * mudaram passam pelo modelo de embeddings (a parte cara). Chunks que
 * sumiram dos arquivos são apagados.
 */
export async function ingestKnowledge(deps: {
  chunks: readonly KnowledgeChunk[];
  embedder: Embedder;
  store: KnowledgeStore;
}): Promise<IngestReport> {
  const { chunks, embedder, store } = deps;
  const existing = await store.hashes();
  const hashed = chunks.map((chunk) => ({ chunk, contentHash: hashOf(chunk, embedder.model) }));
  const changed = hashed.filter((c) => existing.get(c.chunk.id) !== c.contentHash);

  const vectors = await embedder.embed(
    changed.map((c) => embeddingText(c.chunk)),
    'document',
  );
  await store.upsert(changed.map((c, i) => ({ ...c, embedding: vectors[i]! })));
  const removed = await store.removeAllExcept(chunks.map((c) => c.id));

  return { embedded: changed.length, unchanged: chunks.length - changed.length, removed };
}

function hashOf(chunk: KnowledgeChunk, model: string): string {
  const { id, documentId, ...relevant } = chunk; // o id não muda o significado
  void id;
  void documentId;
  return createHash('sha256')
    .update(JSON.stringify({ model, ...relevant }))
    .digest('hex');
}
