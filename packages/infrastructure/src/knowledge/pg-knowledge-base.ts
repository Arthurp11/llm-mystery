import type { KnowledgeBase, KnowledgeQuery, KnowledgeSnippet } from '@mystery/application';
import type { Embedder, KnowledgeChunk } from '@mystery/ai';
import { toVectorLiteral, type Database } from '../persistence/postgres/database.js';

/** Um chunk pronto para gravar: o texto, o vetor e o hash que o gerou. */
export interface StoredChunk {
  readonly chunk: KnowledgeChunk;
  readonly embedding: readonly number[];
  readonly contentHash: string;
}

/** O lado de ESCRITA, usado só pela ingestão (o jogo só lê). */
export interface KnowledgeStore {
  /** id -> hash, para saber o que mudou desde a última ingestão. */
  hashes(): Promise<Map<string, string>>;
  upsert(rows: readonly StoredChunk[]): Promise<void>;
  /** Apaga o que não existe mais nos arquivos. Devolve quantos apagou. */
  removeAllExcept(ids: readonly string[]): Promise<number>;
}

export interface PgKnowledgeBaseOptions {
  /**
   * 'hybrid' (padrão) = significado + palavras, fundidos por RRF.
   * 'vector' = só significado. Existe para o eval comparar as duas.
   */
  readonly mode?: 'hybrid' | 'vector';
  /** Quantos candidatos cada busca traz antes da fusão. */
  readonly candidates?: number;
  /** A constante k do RRF: quanto maior, menos peso para quem está no topo. 60 é o valor clássico. */
  readonly rrfK?: number;
}

/**
 * ADAPTER do port KnowledgeBase com Postgres + pgvector.
 *
 * BUSCA HÍBRIDA: duas buscas sobre os MESMOS trechos permitidos:
 *   - semântica (vetor): acha "anciã" quando o texto diz "velha";
 *   - léxica (full-text): acha "Gleipnir" e "Hodr", que o vetor erra.
 * As duas listas são juntadas por RRF (Reciprocal Rank Fusion): cada trecho
 * soma 1 / (k + posição) em cada lista onde aparece. Usa só a POSIÇÃO, não a
 * nota, porque as notas das duas buscas estão em escalas incomparáveis.
 */
export class PgKnowledgeBase implements KnowledgeBase, KnowledgeStore {
  private readonly mode: 'hybrid' | 'vector';
  private readonly candidates: number;
  private readonly rrfK: number;

  constructor(
    private readonly db: Database,
    private readonly embedder: Embedder,
    options: PgKnowledgeBaseOptions = {},
  ) {
    this.mode = options.mode ?? 'hybrid';
    this.candidates = options.candidates ?? 20;
    this.rrfK = options.rrfK ?? 60;
  }

  async search(query: KnowledgeQuery): Promise<KnowledgeSnippet[]> {
    const [vector] = await this.embedder.embed([query.question], 'query');
    const q = toVectorLiteral(vector!);
    return this.mode === 'vector' ? this.vectorSearch(query, q) : this.hybridSearch(query, q);
  }

  private vectorSearch({ caseId, suspectId, limit }: KnowledgeQuery, q: string) {
    // <=> = distância de cosseno (0 = mesmo sentido). score = 1 - distância.
    // O FILTRO DE PERMISSÃO está no WHERE: o que não passa nem sai do banco.
    return this.db<KnowledgeSnippet[]>`
      SELECT id, title, content, source, 1 - (embedding <=> ${q}) AS score
      FROM knowledge_chunks
      WHERE embedding_model = ${this.embedder.model}
        AND (case_id IS NULL OR case_id = ${caseId})
        AND (public OR ${suspectId} = ANY(known_by))
      ORDER BY embedding <=> ${q}
      LIMIT ${limit}`;
  }

  private hybridSearch({ caseId, suspectId, question, limit }: KnowledgeQuery, q: string) {
    return this.db<KnowledgeSnippet[]>`
      WITH allowed AS (
        -- 1. PERMISSÃO primeiro: as duas buscas só enxergam o que este suspeito pode saber.
        SELECT id, title, content, source, embedding, content_tsv
        FROM knowledge_chunks
        WHERE embedding_model = ${this.embedder.model}
          AND (case_id IS NULL OR case_id = ${caseId})
          AND (public OR ${suspectId} = ANY(known_by))
      ),
      semantic AS (
        SELECT id, row_number() OVER (ORDER BY embedding <=> ${q}) AS rank
        FROM allowed
        ORDER BY embedding <=> ${q}
        LIMIT ${this.candidates}
      ),
      words AS (
        -- plainto_tsquery exige TODAS as palavras (E). Numa pergunta natural isso
        -- quase nunca bate, então trocamos por QUALQUER uma (OU) e deixamos o
        -- ts_rank_cd premiar quem tem mais palavras, e mais próximas.
        SELECT replace(plainto_tsquery('pt_unaccent', ${question})::text, ' & ', ' | ')::tsquery AS query
      ),
      lexical AS (
        SELECT a.id, row_number() OVER (ORDER BY ts_rank_cd(a.content_tsv, w.query) DESC) AS rank
        FROM allowed a, words w
        WHERE a.content_tsv @@ w.query
        ORDER BY rank
        LIMIT ${this.candidates}
      ),
      fused AS (
        -- 2. RRF: quem aparece bem nas DUAS listas sobe; quem só aparece numa ainda pontua.
        SELECT id, sum(1.0 / (${this.rrfK} + rank)) AS score
        FROM (SELECT id, rank FROM semantic UNION ALL SELECT id, rank FROM lexical) ranks
        GROUP BY id
      )
      SELECT a.id, a.title, a.content, a.source, f.score::float8 AS score
      FROM fused f JOIN allowed a USING (id)
      ORDER BY f.score DESC, a.id
      LIMIT ${limit}`;
  }

  async hashes(): Promise<Map<string, string>> {
    const rows = await this.db<{ id: string; content_hash: string }[]>`
      SELECT id, content_hash FROM knowledge_chunks`;
    return new Map(rows.map((r) => [r.id, r.content_hash]));
  }

  async upsert(rows: readonly StoredChunk[]): Promise<void> {
    if (rows.length === 0) return;
    const values = rows.map(({ chunk, embedding, contentHash }) => ({
      id: chunk.id,
      case_id: chunk.caseId,
      title: chunk.title,
      content: chunk.content,
      source: chunk.source,
      public: chunk.public,
      known_by: [...chunk.knownBy],
      embedding: toVectorLiteral(embedding),
      embedding_model: this.embedder.model,
      content_hash: contentHash,
    }));
    await this.db`
      INSERT INTO knowledge_chunks ${this.db(values)}
      ON CONFLICT (id) DO UPDATE SET
        case_id = EXCLUDED.case_id, title = EXCLUDED.title, content = EXCLUDED.content,
        source = EXCLUDED.source, public = EXCLUDED.public, known_by = EXCLUDED.known_by,
        embedding = EXCLUDED.embedding, embedding_model = EXCLUDED.embedding_model,
        content_hash = EXCLUDED.content_hash, updated_at = now()`;
  }

  async removeAllExcept(ids: readonly string[]): Promise<number> {
    const removed = await this.db`
      DELETE FROM knowledge_chunks WHERE NOT (id = ANY(${[...ids]}::text[])) RETURNING id`;
    return removed.length;
  }
}
