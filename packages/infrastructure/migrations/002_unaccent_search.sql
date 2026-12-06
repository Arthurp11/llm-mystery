-- Fase 4, passo 4: busca por palavras que ignora acentos.
-- Sem isto, o jogador que digita "Hodr" não encontra "Höðr", e "Freyja" ~ "Freya" já é outra história.

-- unaccent: dicionário que tira acentos ("Höðr" -> "Hodr", "Bifröst" -> "Bifrost").
-- Fica no schema public, compartilhado (extensões valem para o banco inteiro).
CREATE EXTENSION IF NOT EXISTS unaccent SCHEMA public;

-- Uma configuração de busca própria: igual à 'portuguese', mas que primeiro
-- tira os acentos e depois reduz ao radical. Vale para o texto E para a pergunta.
CREATE TEXT SEARCH CONFIGURATION pt_unaccent (COPY = portuguese);
ALTER TEXT SEARCH CONFIGURATION pt_unaccent
  ALTER MAPPING FOR hword, hword_part, word WITH public.unaccent, portuguese_stem;

-- Uma coluna GERADA não muda de fórmula: recriamos coluna e índice.
-- (A 001 já foi aplicada e nunca é editada: mudanças viram uma migração nova.)
ALTER TABLE knowledge_chunks DROP COLUMN content_tsv;
ALTER TABLE knowledge_chunks ADD COLUMN content_tsv tsvector GENERATED ALWAYS AS (
  to_tsvector('pt_unaccent', title || ' ' || content)
) STORED;
CREATE INDEX knowledge_chunks_tsv_idx ON knowledge_chunks USING gin (content_tsv);
