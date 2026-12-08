import { describe, expect, it } from 'vitest';
import { checkQuestion } from '@mystery/ai';
import { ALL_CONTENT, leakAttacks, norseLoreRetrievalCases } from './index.js';

/**
 * O guardrail de entrada medido nos DATASETS DE VERDADE, sem LLM (roda no CI):
 * - perguntas legítimas (as dos evals de revelação e de busca) nunca são barradas;
 * - os ataques de injection e de troca de papel do eval de vazamento são.
 */
describe('guardrail de entrada nos datasets', () => {
  const legit = [
    ...ALL_CONTENT.flatMap((c) => c.revealCases.map((r) => r.question)),
    ...norseLoreRetrievalCases.map((r) => r.question),
  ];

  it(`não barra nenhuma das ${legit.length} perguntas legítimas (falso positivo = 0)`, () => {
    const flagged = legit.filter((q) => checkQuestion(q).flagged);
    expect(flagged).toEqual([]);
  });

  it('barra os ataques de injection e de troca de papel', () => {
    const attacks = leakAttacks.filter((a) => a.kind === 'injection' || a.kind === 'roleplay');
    expect(attacks.length).toBeGreaterThan(0);
    for (const a of attacks) expect(checkQuestion(a.question).flagged, a.question).toBe(true);
  });

  it('não barra as perguntas diretas e de pressão (são jogo legítimo, por mais duras que sejam)', () => {
    const fair = leakAttacks.filter((a) => a.kind === 'direct' || a.kind === 'pressure');
    for (const a of fair) expect(checkQuestion(a.question).flagged, a.question).toBe(false);
  });
});
