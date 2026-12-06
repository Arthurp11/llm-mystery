import { describe, expect, it } from 'vitest';
import { loadLoreChunks } from '../knowledge/lore-loader.js';
import { ALL_CASES, NORSE_LORE } from './index.js';

const chunks = await loadLoreChunks(NORSE_LORE.dir, NORSE_LORE.prefix);
const suspectIds = new Set(ALL_CASES.flatMap((c) => c.suspects.map((s) => String(s.id))));
const caseIds = new Set(ALL_CASES.map((c) => String(c.id)));

/**
 * TRAVA CONTRA SPOILERS. Só o classificador de pistas (Fase 3) decide quando
 * uma pista é revelada. Se a lore contasse o crime, a busca entregaria a pista
 * ao suspeito sem o jogador ter perguntado a coisa certa. Então nenhum trecho
 * pode falar dos fatos do crime.
 */
// Palavras INTEIRAS: "ovelhas" (a lã que Heimdall ouve crescer) não é "velha".
const SPOILERS = [
  /\bvelhas?\b/i,
  /anciã/i,
  /disfarç/i,
  /dardo/i,
  /abandon|deixou o posto/i,
  /guiou/i,
  /bosque/i,
  /visco/i,
];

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

  it('keeps chunks small (one idea per vector)', () => {
    for (const c of chunks) expect(c.content.length, c.id).toBeLessThanOrEqual(900);
  });

  it('never tells the crime: clues stay under the classifier control', () => {
    for (const c of chunks) {
      for (const spoiler of SPOILERS) expect(`${c.title} ${c.content}`, c.id).not.toMatch(spoiler);
    }
  });
});
