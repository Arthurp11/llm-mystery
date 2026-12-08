import {
  type AccusationJudge,
  ExamineClue,
  InterrogateSuspect,
  MakeAccusation,
  PrepareInterrogation,
  StartInvestigation,
  type SuspectDialogue,
} from '@mystery/application';
import {
  ChainedSuspectDialogue,
  ConversationMemory,
  GuardedSuspectDialogue,
  LlmAccusationJudge,
  TracingLlmClient,
  type LlmClient,
  type TraceSink,
} from '@mystery/ai';
import {
  ALL_CASES,
  ALL_SCRIPTS,
  FailSoftKnowledgeBase,
  FallbackSuspectDialogue,
  JsonlTraceSink,
  InMemoryInvestigationRepository,
  InMemoryMysteryCaseRepository,
  MathRandomSource,
  OllamaClient,
  ScriptedSuspectDialogue,
  UuidIdGenerator,
} from '@mystery/infrastructure';
import type { Config } from './config.js';
import { createKnowledgeBase } from './knowledge.js';
import { currentTraceId } from './observability/trace-context.js';

/** Onde ficam os traces: `.traces/llm.jsonl` na raiz do monorepo (fora do git). */
export const TRACES_FILE = new URL('../../../.traces/llm.jsonl', import.meta.url);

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
  const { dialogue, judge, close } = createDialogue(config);
  return { ...createContainerWith(dialogue, judge), close };
}

/** Monta o container com um diálogo (e juiz) já escolhidos (os testes usam para plugar dublês). */
export function createContainerWith(dialogue: SuspectDialogue, judge?: AccusationJudge): Container {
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
    makeAccusation: new MakeAccusation({
      cases,
      investigations,
      judge,
      onJudgeError: (error) => console.warn('[juiz] falhou, acusação sem nota:', error),
    }),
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
  | 'JUDGE'
  | 'TRACES'
  | 'GUARDRAILS'
  | 'EMBEDDING_MODEL'
  | 'DATABASE_URL'
>;

/** LLM (com a memória dos suspeitos e o roteiro como plano B), ou só o roteiro. */
function createDialogue(config?: DialogueConfig): {
  dialogue: SuspectDialogue;
  judge?: AccusationJudge;
  close: () => Promise<void>;
} {
  const scripted = new ScriptedSuspectDialogue(ALL_SCRIPTS);
  if (!config || config.DIALOGUE === 'scripted') {
    return { dialogue: scripted, close: async () => {} };
  }

  // OBSERVABILIDADE: com traces ligados, o cliente do LLM ganha um decorator que
  // registra cada chamada. Nada abaixo muda: todos recebem um LlmClient.
  const sink: TraceSink | undefined =
    config.TRACES === 'on' ? new JsonlTraceSink(TRACES_FILE) : undefined;
  const ollama = new OllamaClient({
    baseUrl: config.OLLAMA_BASE_URL,
    model: config.OLLAMA_MODEL,
    timeoutMs: config.LLM_TIMEOUT_MS,
  });
  const llm: LlmClient = sink
    ? new TracingLlmClient(ollama, sink, { model: config.OLLAMA_MODEL, currentTraceId })
    : ollama;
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

  // GUARDRAILS por fora da cadeia e por dentro do fallback: uma fala barrada na
  // saída vira falha do LLM, e o roteiro responde no lugar.
  const chained = new ChainedSuspectDialogue(llm, { knowledge, memory });
  const primary =
    config.GUARDRAILS === 'on'
      ? new GuardedSuspectDialogue(chained, (event) => {
          console.warn(`[guardrail] ${event.stage}/${event.rule} (${event.suspectId})`);
          sink?.record({
            kind: 'guardrail',
            traceId: currentTraceId(),
            at: new Date().toISOString(),
            stage: event.stage,
            rule: event.rule,
            suspectId: event.suspectId,
          });
        })
      : chained;
  const dialogue = new FallbackSuspectDialogue(primary, scripted, {
    // O mesmo limite vale para cada chamada (no OllamaClient) e para a cadeia inteira.
    timeoutMs: config.LLM_TIMEOUT_MS,
    onFallback: (error) => console.warn('[diálogo] LLM falhou, usando o roteiro:', error),
  });
  // O juiz usa o mesmo modelo local (Fase 7). Um modelo mais forte só para ele
  // seria o próximo passo: o port AccusationJudge não muda.
  const judge = config.JUDGE === 'on' ? new LlmAccusationJudge(llm) : undefined;
  return { dialogue, judge, close: async () => rag?.db.end() };
}
