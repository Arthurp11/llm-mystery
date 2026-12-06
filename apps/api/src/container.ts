import {
  ExamineClue,
  InterrogateSuspect,
  MakeAccusation,
  StartInvestigation,
} from '@mystery/application';
import {
  ALL_CASES,
  ALL_SCRIPTS,
  InMemoryInvestigationRepository,
  InMemoryMysteryCaseRepository,
  ScriptedSuspectDialogue,
  UuidIdGenerator,
} from '@mystery/infrastructure';

/** Os casos de uso prontos para as rotas usarem. */
export interface Container {
  startInvestigation: StartInvestigation;
  interrogateSuspect: InterrogateSuspect;
  examineClue: ExamineClue;
  makeAccusation: MakeAccusation;
}

/**
 * COMPOSITION ROOT: o ÚNICO lugar que conhece as implementações concretas.
 *
 * Todo o resto do sistema depende de interfaces (ports). Aqui decidimos
 * qual adapter "pluga" em cada port. Para trocar o diálogo roteirizado por
 * um LLM na Fase 3, a mudança é nesta função e em mais nenhum lugar.
 */
export function createContainer(): Container {
  // Adapters (infraestrutura)
  const cases = new InMemoryMysteryCaseRepository(ALL_CASES);
  const investigations = new InMemoryInvestigationRepository();
  const dialogue = new ScriptedSuspectDialogue(ALL_SCRIPTS); // Fase 3: LLM
  const ids = new UuidIdGenerator();

  // Casos de uso (aplicação), recebendo os adapters pelos ports
  return {
    startInvestigation: new StartInvestigation({ cases, investigations, ids }),
    interrogateSuspect: new InterrogateSuspect({ cases, investigations, dialogue }),
    examineClue: new ExamineClue({ cases, investigations }),
    makeAccusation: new MakeAccusation({ cases, investigations }),
  };
}
