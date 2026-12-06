import { readdir, readFile } from 'node:fs/promises';
import { chunkDocument, parseKnowledgeDocument, type KnowledgeChunk } from '@mystery/ai';

/**
 * Lê todos os .md de uma pasta de lore e devolve os chunks prontos para indexar.
 * O id do documento é `prefixo/arquivo` (ex.: norse/deuses), estável entre ingestões.
 */
export async function loadLoreChunks(dir: URL, prefix: string): Promise<KnowledgeChunk[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  const chunks: KnowledgeChunk[] = [];
  for (const file of files) {
    const markdown = await readFile(new URL(file, dir), 'utf8');
    const doc = parseKnowledgeDocument(`${prefix}/${file.replace(/\.md$/, '')}`, markdown);
    chunks.push(...chunkDocument(doc));
  }
  return chunks;
}
