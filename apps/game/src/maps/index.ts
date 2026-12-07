import type { CaseMap } from './case-map.js';
import { deathOfBaldrMap } from './death-of-baldr/index.js';
import { deathOfHreidmarMap } from './death-of-hreidmar/index.js';
import { deathOfSigurdMap } from './death-of-sigurd/index.js';

/**
 * REGISTRO de mapas, pelo id do caso. Para um caso novo: criar a pasta
 * `maps/<id-do-caso>/` e acrescentar o mapa nesta lista. Nenhuma cena muda.
 */
export const ALL_CASE_MAPS: readonly CaseMap[] = [
  deathOfBaldrMap,
  deathOfHreidmarMap,
  deathOfSigurdMap,
];

const BY_CASE: ReadonlyMap<string, CaseMap> = new Map(ALL_CASE_MAPS.map((m) => [m.caseId, m]));

export function getCaseMap(caseId: string): CaseMap | undefined {
  return BY_CASE.get(caseId);
}

export type { CaseMap } from './case-map.js';
export { missingFromMap } from './missing-from-map.js';
