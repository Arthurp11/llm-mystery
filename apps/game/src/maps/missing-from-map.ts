import type { StartInvestigationResponse } from '@mystery/contracts';
import type { Theme } from '../themes/theme.js';
import type { CaseMap } from './case-map.js';

/**
 * Confere o mapa contra a partida que a API abriu: todo suspeito e toda pista
 * de cenário precisam de um lugar no mapa e de arte no tema. Devolve o que
 * falta (vazio = pode jogar).
 *
 * Por que checar no boot: o jogo não enxerga o conteúdo da API (só os
 * contratos), então os testes não conseguem cruzar os dois. Sem esta
 * checagem, um suspeito esquecido no mapa simplesmente não apareceria,
 * e o caso ficaria impossível sem ninguém perceber.
 */
export function missingFromMap(
  caseMap: CaseMap,
  theme: Theme,
  start: Pick<StartInvestigationResponse, 'themeId' | 'suspects' | 'examinables'>,
): string[] {
  const missing: string[] = [];
  if (caseMap.themeId !== start.themeId) {
    missing.push(`o mapa usa o tema "${caseMap.themeId}", mas o caso é "${start.themeId}"`);
  }
  for (const { id } of start.suspects) {
    if (!caseMap.placements.suspects[id]) missing.push(`posição do suspeito "${id}"`);
    if (!theme.characters[id]) missing.push(`sprite do suspeito "${id}"`);
  }
  for (const { id } of start.examinables) {
    const placed = caseMap.placements.examinables[id];
    if (!placed) missing.push(`posição da pista "${id}"`);
    else if (!theme.objects[placed.object])
      missing.push(`objeto "${placed.object}" da pista "${id}"`);
  }
  return missing;
}
