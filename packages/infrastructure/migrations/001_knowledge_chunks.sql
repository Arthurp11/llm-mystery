-- Fase 4: a base de conhecimento dos suspeitos (RAG).
-- Cada linha é um CHUNK: um trecho curto, sobre um único assunto, com o vetor
-- do seu significado e a lista de quem pode saber aquilo.

CREATE TABLE knowledge_chunks (
  -- Estável e legível, ex.: 'lore/heimdall#0' (arquivo de origem + posição).
  id              text PRIMARY KEY,
  -- NULL = lore geral, vale para qualquer caso. Senão, só para aquele caso.
  case_id         text,
  title           text NOT NULL,
  content         text NOT NULL,
  -- De onde veio o fato (ex.: 'Gylfaginning, cap. 49'): permite conferir.
  source          text NOT NULL,

  -- PERMISSÃO (filtro por metadados): todos sabem, ou só os suspeitos listados.
  -- O filtro roda no WHERE do SQL: o que não passa nem chega ao prompt.
  public          boolean NOT NULL DEFAULT false,
  known_by        text[]  NOT NULL DEFAULT '{}',

  -- O SIGNIFICADO: 1024 números vindos do modelo de embeddings.
  -- A dimensão é do modelo (qwen3-embedding:0.6b = 1024). Trocar de modelo
  -- = outra dimensão e vetores incompatíveis: é preciso reingerir tudo.
  embedding       vector(1024) NOT NULL,
  embedding_model text NOT NULL,

  -- As PALAVRAS, para a busca por texto (a outra metade da busca híbrida).
  -- 'portuguese' reduz cada palavra ao radical: "vigiava" e "vigia" -> "vigi".
  -- GENERATED = o Postgres calcula sozinho a cada INSERT/UPDATE.
  content_tsv     tsvector GENERATED ALWAYS AS (
                    to_tsvector('portuguese', title || ' ' || content)
                  ) STORED,

  -- Hash do texto: na reingestão, só recalcula o embedding do que mudou.
  content_hash    text NOT NULL,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- HNSW: grafo em camadas para achar os vizinhos mais próximos em poucos saltos,
-- sem comparar com todas as linhas. É APROXIMADO (troca um pouco de recall por
-- velocidade). vector_cosine_ops = distância de cosseno, o operador <=>.
-- m = vizinhos por nó; ef_construction = capricho na montagem (valores padrão).
CREATE INDEX knowledge_chunks_embedding_idx
  ON knowledge_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- GIN = índice "invertido" (palavra -> linhas onde aparece), como o de um livro.
CREATE INDEX knowledge_chunks_tsv_idx ON knowledge_chunks USING gin (content_tsv);
CREATE INDEX knowledge_chunks_known_by_idx ON knowledge_chunks USING gin (known_by);
