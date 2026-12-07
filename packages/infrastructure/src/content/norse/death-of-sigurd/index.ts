import type { CaseContent } from '../../case-content.js';
import { deathOfSigurd } from './case.js';
import { deathOfSigurdRevealCases } from './reveal-eval.js';
import { deathOfSigurdScript } from './script.js';

export * from './reveal-eval.js';
export { deathOfSigurd, DEATH_OF_SIGURD_ID } from './case.js';

export const deathOfSigurdContent: CaseContent = {
  mysteryCase: deathOfSigurd,
  script: deathOfSigurdScript,
  spoilers: [
    /batente/i, // Gram cravada na porta
    /rastro/i, // o sangue até o galpão
    /galp[ãa]o/i, // onde o pano foi escondido
    /vulto/i, // o que Gudrun viu
    /flanco/i, // o ferimento de Guttorm
    /irmandade/i, // o juramento que só Guttorm não fez
    /risc(?:ou|ad)/i, // a maldição na pedra
    /apunhal/i, // o crime em si
  ],
  revealCases: deathOfSigurdRevealCases,
};
