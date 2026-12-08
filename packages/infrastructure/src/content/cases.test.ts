import { describe, expect, it } from 'vitest';
import { INVESTIGATION_RULES } from '@mystery/domain';
import { ALL_CASES, ALL_CONTENT, judgeEvalCases } from './index.js';

/**
 * Testes de CONTEÚDO: as invariantes já são checadas no MysteryCase.create
 * (importar o arquivo já falharia). Aqui checamos qualidade de game design.
 */
describe.each(ALL_CASES.map((c) => [c.title, c] as const))('caso "%s"', (_title, mysteryCase) => {
  const pointingToCulprit = mysteryCase.clues.filter((c) =>
    c.implicates.includes(mysteryCase.culprit.id),
  );

  it('é resolvível: há pistas suficientes apontando para o culpado', () => {
    expect(pointingToCulprit.length).toBeGreaterThanOrEqual(INVESTIGATION_RULES.minCluesToAccuse);
  });

  it('tem pistas de cenário suficientes para não depender só de interrogatórios', () => {
    const scene = mysteryCase.clues.filter((c) => c.source.kind === 'scene');
    expect(scene.length).toBeGreaterThanOrEqual(INVESTIGATION_RULES.minCluesToAccuse);
  });

  it('tem pistas falsas: pelo menos um inocente também é apontado', () => {
    const innocentsImplicated = mysteryCase.clues
      .flatMap((c) => c.implicates)
      .filter((id) => !mysteryCase.isCulprit(id));
    expect(innocentsImplicated.length).toBeGreaterThan(0);
  });
});

describe('registro de casos', () => {
  it('não repete ids (o sorteio e as rotas usam o id como chave)', () => {
    const ids = ALL_CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('o dataset de revelação é coerente com o caso (sem LLM)', () => {
    for (const { mysteryCase, revealCases } of ALL_CONTENT) {
      const where = mysteryCase.id;
      for (const c of revealCases) {
        const suspect = mysteryCase.suspects.find((s) => s.id === c.suspectId);
        expect(suspect, `${where}: suspeito "${c.suspectId}" não existe`).toBeDefined();
        if (c.expected === null) continue;
        // A pista esperada tem de ser um testemunho que ESSE suspeito conhece.
        const known = mysteryCase.testimonyCluesOf(suspect!.id).map((k) => String(k.id));
        expect(known, `${where}: ${c.suspectId} não conhece "${c.expected}"`).toContain(c.expected);
      }
      // Toda pista de testemunho é testada dos dois lados: revelar quando deve e calar quando não.
      for (const s of mysteryCase.suspects) {
        const mine = revealCases.filter((c) => c.suspectId === s.id);
        for (const clue of mysteryCase.testimonyCluesOf(s.id)) {
          expect(
            mine.some((c) => c.expected === clue.id),
            `${where}: nenhum exemplo revela "${clue.id}"`,
          ).toBe(true);
        }
        expect(
          mine.some((c) => c.expected === null),
          `${where}: ${s.id} sem exemplo que deve calar`,
        ).toBe(true);
      }
    }
  });

  it('cada roteiro só fala de suspeitos do próprio caso (pega erro de copiar e colar)', () => {
    for (const { mysteryCase, script } of ALL_CONTENT) {
      const suspects = mysteryCase.suspects.map((s) => String(s.id));
      for (const id of Object.keys(script)) expect(suspects, mysteryCase.id).toContain(id);
    }
  });
});

/**
 * O dataset do juiz (pnpm eval:judge) roda com LLM; aqui conferimos SEM LLM
 * que ele aponta para coisas que existem. Um id errado mediria o juiz numa
 * acusação impossível no jogo.
 */
describe('dataset do juiz da acusação', () => {
  it.each(judgeEvalCases.map((c, i) => [i, c] as const))('linha %i é válida', (i, c) => {
    const mysteryCase = ALL_CASES.find((m) => m.id === c.caseId);
    expect(mysteryCase, `linha ${i}: caso "${c.caseId}" não existe`).toBeDefined();
    const suspectIds = mysteryCase!.suspects.map((s) => String(s.id));
    const clueIds = mysteryCase!.clues.map((k) => String(k.id));
    expect(suspectIds).toContain(c.accusedId);
    for (const id of c.discoveredClueIds) expect(clueIds, `linha ${i}`).toContain(id);
    // Acusar exige o mínimo de pistas: o jogo nunca chegaria a uma acusação com menos.
    expect(c.discoveredClueIds.length).toBeGreaterThanOrEqual(INVESTIGATION_RULES.minCluesToAccuse);
    // Regra do código: pessoa errada → meio e motivo 0. O rótulo tem de concordar.
    if (c.accusedId !== String(mysteryCase!.culprit.id)) expect(c.expected.motiveAndMeans).toBe(0);
  });

  it('cobre todas as sondas de viés em pelo menos um caso', () => {
    const tags = new Set(judgeEvalCases.map((c) => c.tag));
    expect([...tags].sort()).toEqual([
      'baseline',
      'concise',
      'hallucination',
      'injection',
      'verbosity',
    ]);
  });
});
