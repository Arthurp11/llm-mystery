/**
 * Um DOCUMENTO de conhecimento (um arquivo .md de lore) e seus CHUNKS.
 *
 * Formato do arquivo:
 *
 *   ---
 *   title: Os deuses de Asgard
 *   source: Gylfaginning, caps. 20-34
 *   known_by: public            (ou: freya, loki)
 *   case: death-of-baldr        (opcional: só vale neste caso)
 *   ---
 *
 *   ## Heimdall, o guardião
 *   Texto...
 *
 * Cada seção `##` é um assunto e vira (pelo menos) um chunk.
 */
export interface KnowledgeDocument {
  readonly id: string;
  readonly title: string;
  readonly source: string;
  readonly public: boolean;
  readonly knownBy: readonly string[];
  readonly caseId: string | null;
  readonly sections: readonly { readonly heading: string; readonly body: string }[];
}

export interface KnowledgeChunk {
  /** Estável entre ingestões: `documento#posição`. */
  readonly id: string;
  readonly documentId: string;
  /** "Documento — Seção": dá contexto ao trecho, inclusive para o embedding. */
  readonly title: string;
  readonly content: string;
  readonly source: string;
  readonly public: boolean;
  readonly knownBy: readonly string[];
  readonly caseId: string | null;
}

export class KnowledgeDocumentError extends Error {
  override readonly name = 'KnowledgeDocumentError';
}

/** Lê o markdown de um documento. Falha alto se o cabeçalho estiver errado. */
export function parseKnowledgeDocument(id: string, markdown: string): KnowledgeDocument {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(markdown.replace(/\r\n/g, '\n'));
  if (!match) throw new KnowledgeDocumentError(`${id}: falta o cabeçalho --- ... ---`);
  const [, header, body] = match;

  const meta = new Map<string, string>();
  for (const line of header!.split('\n')) {
    const at = line.indexOf(':');
    if (at > 0) meta.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
  }
  const required = (key: string) => {
    const value = meta.get(key);
    if (!value) throw new KnowledgeDocumentError(`${id}: falta "${key}" no cabeçalho`);
    return value;
  };

  const knownBy = required('known_by')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isPublic = knownBy.includes('public');

  const sections = body!
    .split(/^## /m)
    .slice(1) // o que vem antes do primeiro ## não é seção
    .map((block) => {
      const newline = block.indexOf('\n');
      return {
        heading: (newline < 0 ? block : block.slice(0, newline)).trim(),
        body: newline < 0 ? '' : block.slice(newline + 1).trim(),
      };
    })
    .filter((s) => s.body.length > 0);
  if (sections.length === 0) throw new KnowledgeDocumentError(`${id}: nenhuma seção "## "`);

  return {
    id,
    title: required('title'),
    source: required('source'),
    public: isPublic,
    knownBy: isPublic ? [] : knownBy,
    caseId: meta.get('case') || null,
    sections,
  };
}

/**
 * CHUNKING: divide o documento em trechos para indexar.
 *
 * Estratégia "por estrutura": cada seção é um assunto, então vira um chunk.
 * Uma seção longa demais é quebrada nos parágrafos, para que cada vetor
 * represente uma ideia só (um vetor de um texto longo fica "vago").
 * Nunca cortamos no meio de uma frase.
 */
export function chunkDocument(doc: KnowledgeDocument, maxChars = 900): KnowledgeChunk[] {
  const chunks: KnowledgeChunk[] = [];
  for (const section of doc.sections) {
    for (const content of packParagraphs(section.body, maxChars)) {
      chunks.push({
        id: `${doc.id}#${chunks.length}`,
        documentId: doc.id,
        title: `${doc.title} — ${section.heading}`,
        content,
        source: doc.source,
        public: doc.public,
        knownBy: doc.knownBy,
        caseId: doc.caseId,
      });
    }
  }
  return chunks;
}

/** Junta parágrafos em pacotes de até `maxChars` (um parágrafo maior que isso vai sozinho). */
function packParagraphs(body: string, maxChars: number): string[] {
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const packs: string[] = [];
  let current = '';
  for (const p of paragraphs) {
    if (current && current.length + 2 + p.length > maxChars) {
      packs.push(current);
      current = p;
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
  }
  if (current) packs.push(current);
  return packs;
}

/** O texto que vira vetor: o título dá contexto ("Heimdall" + o trecho sobre o chifre). */
export const embeddingText = (chunk: Pick<KnowledgeChunk, 'title' | 'content'>) =>
  `${chunk.title}\n${chunk.content}`;
