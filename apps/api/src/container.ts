import {
  ExamineClue,
  InterrogateSuspect,
  MakeAccusation,
  PrepareInterrogation,
  StartInvestigation,
  type SuspectDialogue,
} from '@mystery/application';
import { ChainedSuspectDialogue, ConversationMemory } from '@mystery/ai';
import {
  ALL_CASES,
  ALL_SCRIPTS,
  FailSoftKnowledgeBase,
  FallbackSuspectDialogue,
  InMemoryInvestigationRepository,
  InMemoryMysteryCaseRepository,
  MathRandomSource,
  OllamaClient,
  ScriptedSuspectDialogue,
  UuidIdGenerator,
} from '@mystery/infrastructure';
import type { Config } from './config.js';
import { createKnowledgeBase } from './knowledge.js';

/** Os casos de uso prontos para as rotas usarem. */
export interface Container {
  startInvestigation: StartInvestigation;
  interrogateSuspect: InterrogateSuspect;
  prepareInterrogation: PrepareInterrogation;
  examineClue: ExamineClue;
  makeAccusation: MakeAccusation;
  /** Libera recursos (conexões com o banco). O servidor chama ao desligar. */
  close(): Promise<void>;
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
  const { dialogue, close } = createDialogue(config);
  return { ...createContainerWith(dialogue), close };
}

/** Monta o container com um diálogo já escolhido (os testes usam para plugar um dublê). */
export function createContainerWith(dialogue: SuspectDialogue): Container {
  // Adapters (infraestrutura)
  const cases = new InMemoryMysteryCaseRepository(ALL_CASES);
  const investigations = new InMemoryInvestigationRepository();
  const ids = new UuidIdGenerator();
  const random = new MathRandomSource();

  // Casos de uso (aplicação), recebendo os adapters pelos ports
  return {
    startInvestigation: new StartInvestigation({ cases, investigations, ids, random }),
    interrogateSuspect: new InterrogateSuspect({ cases, investigations, dialogue }),
    prepareInterrogation: new PrepareInterrogation({ cases, investigations, dialogue }),
    examineClue: new ExamineClue({ cases, investigations }),
    makeAccusation: new MakeAccusation({ cases, investigations }),
    close: async () => {},
  };
}

type DialogueConfig = Pick<
  Config,
  | 'DIALOGUE'
  | 'OLLAMA_BASE_URL'
  | 'OLLAMA_MODEL'
  | 'LLM_TIMEOUT_MS'
  | 'RAG'
  | 'MEMORY'
  | 'EMBEDDING_MODEL'
  | 'DATABASE_URL'
>;

/** LLM (com a memória dos suspeitos e o roteiro como plano B), ou só o roteiro. */
function createDialogue(config?: DialogueConfig): {
  dialogue: SuspectDialogue;
  close: () => Promise<void>;
} {
  const scripted = new ScriptedSuspectDialogue(ALL_SCRIPTS);
  if (!config || config.DIALOGUE === 'scripted') {
    return { dialogue: scripted, close: async () => {} };
  }

  const llm = new OllamaClient({
    baseUrl: config.OLLAMA_BASE_URL,
    model: config.OLLAMA_MODEL,
    timeoutMs: config.LLM_TIMEOUT_MS,
  });
  const rag = config.RAG === 'on' ? createKnowledgeBase(config) : undefined;
  // A memória é opcional: banco ou embedder fora = suspeito sem lembranças, não sem resposta.
  const knowledge =
    rag &&
    new FailSoftKnowledgeBase(rag.knowledge, (error) =>
      console.warn('[conhecimento] busca falhou, respondendo sem lembranças:', error),
    );

  // Resumo das trocas antigas, feito em segundo plano (desligado por padrão, ver config).
  const memory =
    config.MEMORY === 'on'
      ? new ConversationMemory(llm, {
          onError: (error) =>
            console.warn('[memória] resumo falhou, usando o histórico literal:', error),
        })
      : undefined;

  const dialogue = new FallbackSuspectDialogue(
    new ChainedSuspectDialogue(llm, { knowledge, memory }),
    scripted,
    {
      // O mesmo limite vale para cada chamada (no OllamaClient) e para a cadeia inteira.
      timeoutMs: config.LLM_TIMEOUT_MS,
      onFallback: (error) => console.warn('[diálogo] LLM falhou, usando o roteiro:', error),
    },
  );
  return { dialogue, close: async () => rag?.db.end() };
}
