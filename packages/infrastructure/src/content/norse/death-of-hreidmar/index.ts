import type { CaseContent } from '../../case-content.js';
import { deathOfHreidmar } from './case.js';
import { deathOfHreidmarRevealCases } from './reveal-eval.js';
import { deathOfHreidmarScript } from './script.js';

export * from './reveal-eval.js';
export { deathOfHreidmar, DEATH_OF_HREIDMAR_ID } from './case.js';

export const deathOfHreidmarContent: CaseContent = {
  mysteryCase: deathOfHreidmar,
  script: deathOfHreidmarScript,
  spoilers: [
    /\belmos?\b/i, // o elmo do terror (o que Andvari viu)
    /escamas?/i, // as escamas de Andvari no caminho
    /soleira/i, // o martelo largado na porta
    /pr[óo]prio sangue/i, // as últimas palavras
    /matou o (?:pr[óo]prio )?pai|parric[ií]d/i, // a solução, contada por outro caso
  ],
  revealCases: deathOfHreidmarRevealCases,
};
