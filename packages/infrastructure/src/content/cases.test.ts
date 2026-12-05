import { describe, expect, it } from 'vitest';
import { INVESTIGATION_RULES } from '@mystery/domain';
import { ALL_CASES } from './index.js';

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
