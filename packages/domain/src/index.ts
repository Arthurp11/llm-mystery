/**
 * @mystery/domain — camada mais interna da Clean Architecture.
 * Regras puras do jogo. NÃO importa nada de fora (o dependency-cruiser garante).
 */
export * from './shared/result.js';
export * from './shared/identifiers.js';
export * from './rules.js';
export type * from './suspect.js';
export type * from './clue.js';
export * from './mystery-case.js';
export * from './investigation.js';
