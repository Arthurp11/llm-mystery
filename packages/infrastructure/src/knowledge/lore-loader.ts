import { readdir, readFile } from 'node:fs/promises';
import {
  chunkDocument,
  parseKnowledgeDocument,
  type KnowledgeChunk,
  type KnowledgeDocument,
} from '@mystery/ai';

/**
 * Lê todos os .md de uma pasta de lore e devolve os chunks prontos para indexar.
 * O id do documento é `prefixo/arquivo` (ex.: norse/deuses), estável entre ingestões.
 */
export async function loadLoreChunks(dir: URL, prefix: string): Promise<KnowledgeChunk[]> {
  return (await loadLoreDocuments(dir, prefix)).flatMap((doc) => chunkDocument(doc));
}

/** Os documentos inteiros (sem fatiar), em ordem de arquivo. O servidor MCP expõe os públicos. */
export async function loadLoreDocuments(dir: URL, prefix: string): Promise<KnowledgeDocument[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  const docs: KnowledgeDocument[] = [];
  for (const file of files) {
    const markdown = await readFile(new URL(file, dir), 'utf8');
    docs.push(parseKnowledgeDocument(`${prefix}/${file.replace(/\.md$/, '')}`, markdown));
  }
  return docs;
}
