import type { CaseScript } from '../dialogue/scripted-suspect-dialogue.js';
import { deathOfBaldr, DEATH_OF_BALDR_ID } from './norse/death-of-baldr.js';
import { deathOfBaldrScript } from './norse/death-of-baldr.script.js';

export { deathOfBaldr, DEATH_OF_BALDR_ID } from './norse/death-of-baldr.js';
export * from './norse/death-of-baldr.reveal-eval.js';
export * from './norse/lore.retrieval-eval.js';

/** Fichas de lore nórdica (markdown) para a base de conhecimento (RAG). */
export const NORSE_LORE = { dir: new URL('./norse/lore/', import.meta.url), prefix: 'norse' };

/** Todos os casos disponíveis no jogo. */
export const ALL_CASES = [deathOfBaldr] as const;

/** Roteiros sem IA, por caso (chave = caseId). */
export const ALL_SCRIPTS: Readonly<Record<string, CaseScript>> = {
  [DEATH_OF_BALDR_ID]: deathOfBaldrScript,
};
