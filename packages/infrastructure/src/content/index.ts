import type { CaseScript } from '../dialogue/scripted-suspect-dialogue.js';
import { deathOfBaldr, DEATH_OF_BALDR_ID } from './norse/death-of-baldr.js';
import { deathOfBaldrScript } from './norse/death-of-baldr.script.js';

export { deathOfBaldr, DEATH_OF_BALDR_ID } from './norse/death-of-baldr.js';
export * from './norse/death-of-baldr.reveal-eval.js';

/** Todos os casos disponíveis no jogo. */
export const ALL_CASES = [deathOfBaldr] as const;

/** Roteiros sem IA, por caso (chave = caseId). */
export const ALL_SCRIPTS: Readonly<Record<string, CaseScript>> = {
  [DEATH_OF_BALDR_ID]: deathOfBaldrScript,
};
