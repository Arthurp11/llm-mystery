import {
  ExamineClue,
  InterrogateSuspect,
  MakeAccusation,
  StartInvestigation,
  type SuspectDialogue,
} from '@mystery/application';
import { ChainedSuspectDialogue } from '@mystery/ai';
import {
  ALL_CASES,
  ALL_SCRIPTS,
  FallbackSuspectDialogue,
  InMemoryInvestigationRepository,
  InMemoryMysteryCaseRepository,
  OllamaClient,
  ScriptedSuspectDialogue,
  UuidIdGenerator,
} from '@mystery/infrastructure';
import type { Config } from './config.js';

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
 * qual adapter "pluga" em cada port. Trocar o roteiro pelo LLM (Fase 3)
 * mudou esta função e mais nenhum caso de uso, nem o domínio.
 *
 * Sem `config` (ex.: nos testes), usa só o roteiro: rápido e previsível.
 */
export function createContainer(config?: DialogueConfig): Container {
  return createContainerWith(createDialogue(config));
}

/** Monta o container com um diálogo já escolhido (os testes usam para plugar um dublê). */
export function createContainerWith(dialogue: SuspectDialogue): Container {
  // Adapters (infraestrutura)
  const cases = new InMemoryMysteryCaseRepository(ALL_CASES);
  const investigations = new InMemoryInvestigationRepository();
  const ids = new UuidIdGenerator();

  // Casos de uso (aplicação), recebendo os adapters pelos ports
  return {
    startInvestigation: new StartInvestigation({ cases, investigations, ids }),
    interrogateSuspect: new InterrogateSuspect({ cases, investigations, dialogue }),
    examineClue: new ExamineClue({ cases, investigations }),
    makeAccusation: new MakeAccusation({ cases, investigations }),
  };
}

type DialogueConfig = Pick<
  Config,
  'DIALOGUE' | 'OLLAMA_BASE_URL' | 'OLLAMA_MODEL' | 'LLM_TIMEOUT_MS'
>;

/** LLM com o roteiro como plano B, ou só o roteiro. */
function createDialogue(config?: DialogueConfig): SuspectDialogue {
  const scripted = new ScriptedSuspectDialogue(ALL_SCRIPTS);
  if (!config || config.DIALOGUE === 'scripted') return scripted;

  const llm = new OllamaClient({
    baseUrl: config.OLLAMA_BASE_URL,
    model: config.OLLAMA_MODEL,
    timeoutMs: config.LLM_TIMEOUT_MS,
  });
  return new FallbackSuspectDialogue(new ChainedSuspectDialogue(llm), scripted, {
    // O mesmo limite vale para cada chamada (no OllamaClient) e para a cadeia inteira.
    timeoutMs: config.LLM_TIMEOUT_MS,
    onFallback: (error) => console.warn('[diálogo] LLM falhou, usando o roteiro:', error),
  });
}
