import type { CaseContent } from '../../case-content.js';
import { deathOfBaldr } from './case.js';
import { deathOfBaldrRevealCases } from './reveal-eval.js';
import { deathOfBaldrScript } from './script.js';

export { deathOfBaldr, DEATH_OF_BALDR_ID } from './case.js';
export * from './reveal-eval.js';

export const deathOfBaldrContent: CaseContent = {
  mysteryCase: deathOfBaldr,
  script: deathOfBaldrScript,
  spoilers: [
    // Palavras INTEIRAS: "ovelhas" (a lã que Heimdall ouve crescer) não é "velha".
    /\bvelhas?\b/i,
    /anciã/i,
    /disfarç/i,
    /dardo/i,
    /abandon|deixou o posto/i,
    /guiou/i,
    /bosque/i,
    /visco/i,
  ],
  revealCases: deathOfBaldrRevealCases,
};
