/**
 * @mystery/application — casos de uso + ports.
 * Depende só de @mystery/domain.
 */
export { GAME_TITLE } from '@mystery/domain';
export type * from './ports/repositories.js';
export type * from './ports/suspect-dialogue.js';
export type * from './ports/cancel-signal.js';
export type * from './ports/knowledge-base.js';
export type * from './ports/id-generator.js';
export type * from './ports/random-source.js';
export type * from './ports/accusation-judge.js';
export type * from './errors.js';
export * from './views.js';
export * from './use-cases/start-investigation.js';
export * from './use-cases/interrogate-suspect.js';
export * from './use-cases/prepare-interrogation.js';
export * from './use-cases/examine-clue.js';
export * from './use-cases/make-accusation.js';
