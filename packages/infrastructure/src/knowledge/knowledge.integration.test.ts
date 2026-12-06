import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Embedder, KnowledgeChunk } from '@mystery/ai';
import { CaseId, SuspectId } from '@mystery/domain';
import type { Database } from '../persistence/postgres/database.js';
import { createTestDatabase, TEST_DATABASE_URL } from '../persistence/postgres/test-database.js';
import { ingestKnowledge } from './ingest.js';
import { PgKnowledgeBase } from './pg-knowledge-base.js';

/**
 * Embedder FALSO e previsível: cada palavra-chave é um eixo do vetor.
 * "lobo" e "corrente" ficam perto; "colar" fica longe dos dois.
 */
const KEYWORDS = ['lobo', 'corrente', 'colar', 'ponte'];
class KeywordEmbedder implements Embedder {
  readonly model = 'keywords';
  calls = 0;
  async embed(texts: readonly string[]) {
    this.calls += texts.length;
    return texts.map((t) => {
      const v = new Array<number>(1024).fill(0);
      v[1023] = 0.01; // nunca um vetor zero (o cosseno não existe para ele)
      KEYWORDS.forEach((k, i) => {
        if (t.toLowerCase().includes(k)) v[i] = 1;
      });
      return v;
    });
  }
}

const chunk = (
  id: string,
  content: string,
  extra: Partial<KnowledgeChunk> = {},
): KnowledgeChunk => ({
  id,
  documentId: id.split('#')[0]!,
  title: id,
  content,
  source: 'teste',
  public: true,
  knownBy: [],
  caseId: null,
  ...extra,
});

const LORE = [
  chunk('fenrir#0', 'A corrente que prendeu o lobo.', { public: false, knownBy: ['tyr'] }),
  chunk('deuses#0', 'Fenrir é um lobo enorme.'),
  chunk('colar#0', 'O colar de Freya.', { public: false, knownBy: ['freya', 'loki'] }),
  chunk('ponte#0', 'A ponte do arco-íris.'),
  chunk('outro-caso#0', 'Um lobo de outro caso.', { caseId: 'outro' }),
];

describe.skipIf(!TEST_DATABASE_URL)('PgKnowledgeBase + ingestão (integração)', () => {
  let db: Database;
  let drop: () => Promise<void>;
  let embedder: KeywordEmbedder;
  let kb: PgKnowledgeBase;

  beforeAll(async () => {
    ({ db, drop } = await createTestDatabase());
  });
  afterAll(() => drop?.());
  beforeEach(async () => {
    await db`DELETE FROM knowledge_chunks`;
    embedder = new KeywordEmbedder();
    kb = new PgKnowledgeBase(db, embedder);
  });

  const ids = (suspect: string, question: string, limit = 5, base: PgKnowledgeBase = kb) =>
    base
      .search({ caseId: CaseId('baldr'), suspectId: SuspectId(suspect), question, limit })
      .then((r) => r.map((s) => s.id));

  it('ranks by meaning and only shows what THIS suspect may know', async () => {
    await ingestKnowledge({ chunks: LORE, embedder, store: kb });
    expect(await ids('tyr', 'a corrente do lobo', 2)).toEqual(['fenrir#0', 'deuses#0']);
    // Heimdall não conhece a ficha restrita de Tyr: nem aparece.
    expect(await ids('heimdall', 'a corrente do lobo')).not.toContain('fenrir#0');
    expect(await ids('heimdall', 'o colar')).not.toContain('colar#0');
    expect(await ids('loki', 'o colar', 1)).toEqual(['colar#0']);
  });

  it('ignores knowledge that belongs to another case', async () => {
    await ingestKnowledge({ chunks: LORE, embedder, store: kb });
    expect(await ids('tyr', 'lobo')).not.toContain('outro-caso#0');
  });

  it('is idempotent: a second ingestion embeds nothing', async () => {
    expect(await ingestKnowledge({ chunks: LORE, embedder, store: kb })).toEqual({
      embedded: 5,
      unchanged: 0,
      removed: 0,
    });
    embedder.calls = 0;
    expect(await ingestKnowledge({ chunks: LORE, embedder, store: kb })).toEqual({
      embedded: 0,
      unchanged: 5,
      removed: 0,
    });
    expect(embedder.calls).toBe(0);
  });

  it('re-embeds what changed (text OR permissions) and deletes what disappeared', async () => {
    await ingestKnowledge({ chunks: LORE, embedder, store: kb });
    const edited = [
      { ...LORE[0]!, knownBy: ['tyr', 'heimdall'] }, // só a permissão mudou
      ...LORE.slice(1, 4), // 'outro-caso#0' foi apagado dos arquivos
    ];
    expect(await ingestKnowledge({ chunks: edited, embedder, store: kb })).toEqual({
      embedded: 1,
      unchanged: 3,
      removed: 1,
    });
    expect(await ids('heimdall', 'a corrente do lobo', 1)).toEqual(['fenrir#0']);
  });

  describe('hybrid search (vector + words, fused by RRF)', () => {
    // O embedder falso não conhece "Gleipnir" nem "Höðr": para o vetor, a pergunta
    // "o que é Gleipnir?" não tem palavra-chave nenhuma, e o trecho mais parecido
    // com ela é o "salão vazio" (também sem nenhuma). Só a busca por palavras acerta.
    const RARE = [
      chunk('gleipnir#0', 'Gleipnir, a fita dos anões que prendeu o lobo.', {
        public: false,
        knownBy: ['tyr'],
      }),
      chunk('hodr#0', 'Höðr é cego e vive perto da ponte.'),
      chunk('vazio#0', 'Um salão vazio.'),
      chunk('lobo#0', 'Um lobo qualquer.'),
    ];

    it('finds rare names that the vector misses', async () => {
      await ingestKnowledge({ chunks: RARE, embedder, store: kb });
      const vectorOnly = new PgKnowledgeBase(db, embedder, { mode: 'vector' });
      expect(await ids('tyr', 'o que é Gleipnir?', 1, vectorOnly)).toEqual(['vazio#0']);
      expect(await ids('tyr', 'o que é Gleipnir?', 1)).toEqual(['gleipnir#0']);
    });

    it('ignores accents: "Hodr" finds "Höðr"', async () => {
      await ingestKnowledge({ chunks: RARE, embedder, store: kb });
      expect(await ids('loki', 'quem é Hodr', 1)).toEqual(['hodr#0']);
    });

    it('keeps the permission filter on the word search too', async () => {
      await ingestKnowledge({ chunks: RARE, embedder, store: kb });
      expect(await ids('heimdall', 'Gleipnir')).not.toContain('gleipnir#0');
    });

    it('still answers when the question has no useful words (only stopwords)', async () => {
      await ingestKnowledge({ chunks: RARE, embedder, store: kb });
      expect(await ids('tyr', 'o que é isso?', 3)).toHaveLength(3);
    });
  });
});
