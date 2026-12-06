import type { CaseId, SuspectId } from '@mystery/domain';

export interface KnowledgeQuery {
  readonly caseId: CaseId;
  /** QUEM pergunta: a busca só enxerga o que este suspeito pode saber. */
  readonly suspectId: SuspectId;
  readonly question: string;
  /** Quantos trechos no máximo (cada um ocupa tokens no prompt). */
  readonly limit: number;
}

/** Um trecho de conhecimento encontrado, pronto para entrar no prompt. */
export interface KnowledgeSnippet {
  readonly id: string;
  readonly title: string;
  readonly content: string;
  /** De onde veio (ex.: "Gylfaginning, cap. 27"). */
  readonly source: string;
  /** Relevância: maior = mais relevante. A escala depende de quem implementa. */
  readonly score: number;
}

/**
 * PORT: "o que este suspeito sabe sobre esta pergunta?" (o R do RAG).
 *
 * Fala a língua do JOGO: suspeito, caso, pergunta. Vetores, embeddings e SQL
 * são detalhes de quem implementa (hoje, Postgres + pgvector).
 *
 * Regra de permissão: só volta o que é público ou o que este suspeito conhece.
 */
export interface KnowledgeBase {
  search(query: KnowledgeQuery): Promise<readonly KnowledgeSnippet[]>;
}
