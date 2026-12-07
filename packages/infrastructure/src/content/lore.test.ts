import { describe, expect, it } from 'vitest';
import { loadLoreChunks } from '../knowledge/lore-loader.js';
import { ALL_CASES, ALL_CONTENT, NORSE_LORE, norseLoreRetrievalCases } from './index.js';

const chunks = await loadLoreChunks(NORSE_LORE.dir, NORSE_LORE.prefix);
const suspectIds = new Set(ALL_CASES.flatMap((c) => c.suspects.map((s) => String(s.id))));
const caseIds = new Set(ALL_CASES.map((c) => String(c.id)));

/**
 * TRAVA CONTRA SPOILERS. Só o classificador de pistas (Fase 3) decide quando
 * uma pista é revelada. Se a lore contasse o crime, a busca entregaria a pista
 * ao suspeito sem o jogador ter perguntado a coisa certa. Então nenhum trecho
 * pode falar dos fatos de NENHUM crime: os casos dividem o mesmo mundo, e o
 * sorteio pode trazer qualquer um primeiro.
 */
const SPOILERS = ALL_CONTENT.flatMap((c) =>
  c.spoilers.map((pattern) => [c.mysteryCase.id, pattern] as const),
);

describe('Norse lore (base de conhecimento)', () => {
  it('parses every file into chunks', () => {
    expect(chunks.length).toBeGreaterThan(10);
  });

  it('only restricts knowledge to suspects and cases that exist', () => {
    for (const c of chunks) {
      for (const who of c.knownBy) expect(suspectIds, `${c.id}: ${who}`).toContain(who);
      if (c.caseId) expect(caseIds, c.id).toContain(c.caseId);
    }
  });

  it('labels the retrieval dataset with chunks the suspect can actually find', () => {
    const byId = new Map(chunks.map((c) => [c.id, c]));
    for (const q of norseLoreRetrievalCases) {
      const where = `${q.caseId} / ${q.suspectId}: "${q.question}"`;
      expect(caseIds, where).toContain(q.caseId);
      for (const id of q.relevant) {
        const chunk = byId.get(id);
        // Os ids são "arquivo#posição": editar uma ficha pode deslocar a posição.
        expect(chunk, `${where}: trecho ${id} não existe`).toBeDefined();
        // A busca filtra por caso e por permissão: um rótulo inalcançável nunca acertaria.
        expect([null, q.caseId], `${where}: ${id} é de outro caso`).toContain(chunk!.caseId);
        const allowed = chunk!.public || chunk!.knownBy.includes(q.suspectId);
        expect(allowed, `${where}: ${q.suspectId} não pode ver ${id}`).toBe(true);
      }
    }
  });

  it('keeps chunks small (one idea per vector)', () => {
    for (const c of chunks) expect(c.content.length, c.id).toBeLessThanOrEqual(900);
  });

  it('never tells a crime: clues stay under the classifier control', () => {
    for (const c of chunks) {
      for (const [caseId, spoiler] of SPOILERS) {
        expect(`${c.title} ${c.content}`, `${c.id} (crime de ${caseId})`).not.toMatch(spoiler);
      }
    }
  });
});
