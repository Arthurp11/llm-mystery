import type { MysteryCase } from '@mystery/domain';
import type { CaseScript } from '../dialogue/scripted-suspect-dialogue.js';
import type { CaseContent } from './case-content.js';
import { deathOfBaldrContent } from './norse/death-of-baldr/index.js';
import { deathOfHreidmarContent } from './norse/death-of-hreidmar/index.js';
import { deathOfSigurdContent } from './norse/death-of-sigurd/index.js';

export type * from './case-content.js';
export * from './norse/death-of-baldr/index.js';
export * from './norse/death-of-hreidmar/index.js';
export * from './norse/death-of-sigurd/index.js';
export * from './norse/lore.retrieval-eval.js';
export * from './norse/judge-eval.js';
export * from './norse/leak-eval.js';

/** Fichas de lore nórdica (markdown) para a base de conhecimento (RAG). */
export const NORSE_LORE = { dir: new URL('./norse/lore/', import.meta.url), prefix: 'norse' };

/**
 * REGISTRO de casos: a única lista que precisa mudar para um caso novo entrar
 * no jogo (e no sorteio). O resto é derivado daqui.
 */
export const ALL_CONTENT: readonly CaseContent[] = [
  deathOfBaldrContent,
  deathOfHreidmarContent,
  deathOfSigurdContent,
];

/** Todos os casos disponíveis no jogo. */
export const ALL_CASES: readonly MysteryCase[] = ALL_CONTENT.map((c) => c.mysteryCase);

/** Roteiros sem IA, por caso (chave = caseId). */
export const ALL_SCRIPTS: Readonly<Record<string, CaseScript>> = Object.fromEntries(
  ALL_CONTENT.map((c) => [c.mysteryCase.id, c.script]),
);
