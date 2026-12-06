import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from './database.js';
import { toVectorLiteral } from './database.js';
import { runMigrations } from './migrate.js';
import { createTestDatabase, TEST_DATABASE_URL } from './test-database.js';

/** Um vetor de 1024 posições com `value` só na posição `at` (fácil de raciocinar). */
const axis = (at: number, value = 1) => {
  const v = new Array<number>(1024).fill(0);
  v[at] = value;
  return v;
};

describe.skipIf(!TEST_DATABASE_URL)('Postgres migrations + pgvector (integração)', () => {
  let db: Database;
  let drop: () => Promise<void>;

  beforeAll(async () => {
    ({ db, drop } = await createTestDatabase());
  });
  afterAll(() => drop?.());

  const insert = (id: string, vector: number[], content: string, extra = {}) => {
    const row = {
      id,
      title: id,
      content,
      source: 'teste',
      embedding: toVectorLiteral(vector),
      embedding_model: 'teste',
      content_hash: id,
      ...extra,
    };
    return db`INSERT INTO knowledge_chunks ${db(row)}`;
  };

  it('applies each migration once (running again does nothing)', async () => {
    expect(await runMigrations(db)).toEqual([]);
    const versions = await db`SELECT version FROM schema_migrations`;
    expect(versions.map((r) => r.version)).toEqual(['001_knowledge_chunks', '002_unaccent_search']);
  });

  it('orders by cosine distance (<=>): closest meaning first', async () => {
    await insert('perto', [...axis(0, 0.9).slice(0, 1), 0.1, ...axis(0).slice(2)], 'a');
    await insert('longe', axis(1), 'b');
    await insert('oposto', axis(0, -1), 'c');

    const rows = await db<{ id: string; distance: number }[]>`
      SELECT id, embedding <=> ${toVectorLiteral(axis(0))} AS distance
      FROM knowledge_chunks ORDER BY distance`;
    expect(rows.map((r) => r.id)).toEqual(['perto', 'longe', 'oposto']);
    // cosseno: mesma direção ~0, perpendicular = 1, oposto = 2
    expect(rows[1]!.distance).toBeCloseTo(1);
    expect(rows[2]!.distance).toBeCloseTo(2);
  });

  it('stems Portuguese words and drops stopwords ("quem guardava a ponte" finds "guarda")', async () => {
    await insert('heimdall', axis(2), 'Heimdall guarda a ponte Bifröst dia e noite.');
    const rows = await db`
      SELECT id FROM knowledge_chunks
      WHERE content_tsv @@ plainto_tsquery('portuguese', 'quem guardava a ponte')`;
    expect(rows.map((r) => r.id)).toEqual(['heimdall']);
  });

  it('documents the stemmer limits: inconsistent stems and accents', async () => {
    const [row] = await db<{ vigia: string; vigiava: string; hodr: boolean }[]>`
      SELECT to_tsvector('portuguese', 'vigia')::text AS vigia,
             to_tsvector('portuguese', 'vigiava')::text AS vigiava,
             to_tsvector('portuguese', 'Höðr') @@ plainto_tsquery('portuguese', 'Hodr') AS hodr`;
    // "vigia" -> vig, "vigiava" -> vigi: não se encontram. O vetor cobre esses casos.
    expect(row!.vigia).not.toEqual(row!.vigiava);
    // Na 'portuguese', "Hodr" não acha "Höðr" (a 002 cria a 'pt_unaccent', que resolve).
    expect(row!.hodr).toBe(false);
  });

  it('rejects a vector with the wrong dimension (model mismatch)', async () => {
    await expect(insert('errado', [1, 2, 3], 'x')).rejects.toThrow(/dimensions/);
  });
});
