/**
 * PORT: "transforme textos em vetores de significado" (embeddings).
 *
 * `kind` existe porque muitos modelos são ASSIMÉTRICOS: a pergunta e o documento
 * têm formatos diferentes, e o modelo acerta mais quando sabe qual é qual
 * (o qwen3-embedding, por exemplo, pede uma instrução só antes da pergunta).
 */
export interface Embedder {
  /** Nome do modelo: vetores de modelos diferentes NÃO são comparáveis. */
  readonly model: string;
  /** Um vetor por texto, na mesma ordem. Rejeita com `LlmError` se o provedor falhar. */
  embed(texts: readonly string[], kind: 'query' | 'document'): Promise<number[][]>;
}

/**
 * Instrução para a PERGUNTA no qwen3-embedding (o documento vai sem nada).
 * Em inglês, como recomenda o autor do modelo, mesmo com textos em português.
 */
export const QWEN3_QUERY_INSTRUCTION =
  'Given a question that a player asks a character of Norse mythology, retrieve lore passages that help the character answer it';

/** O formato que o qwen3-embedding espera para perguntas. */
export const qwen3Query = (instruction: string) => (question: string) =>
  `Instruct: ${instruction}\nQuery:${question}`;
