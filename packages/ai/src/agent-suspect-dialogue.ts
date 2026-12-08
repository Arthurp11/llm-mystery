import { z } from 'zod';
import type {
  CancelSignal,
  KnowledgeBase,
  KnowledgeSnippet,
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOptions,
  SuspectDialogueOutput,
} from '@mystery/application';
import type { Clue } from '@mystery/domain';
import { runAgent, type AgentOutcome, type AgentStep, type AgentTool } from './agent/run-agent.js';
import type { LlmClient, Sampling } from './llm-client.js';
import {
  CLASSIFIER_MAX_TOKENS,
  fieldDeltas,
  NPC_HISTORY_WINDOW,
  NPC_SAMPLING,
  NPC_TEMPERATURE,
  SPEECH_MAX_TOKENS,
} from './npc-defaults.js';
import {
  buildPlannerMessages,
  DECIDIR_DESCRIPTION,
  LEMBRAR_DESCRIPTION,
  PLANNER_NONE,
  plannerDecisionSchema,
} from './prompts/agent/planner-v1.js';
import { DEFAULT_SPEECH_PROMPT, type SpeechPrompt } from './prompts/chained/index.js';
import { speechSchema } from './prompts/chained/speech-v1.js';

export interface AgentSuspectDialogueOptions {
  readonly knowledge?: KnowledgeBase;
  /**
   * Além das buscas do agente, faz a busca "fixa" da Fase 4 (com a pergunta)
   * em paralelo e junta as duas. Rede de segurança para quando o agente não busca.
   */
  readonly alwaysRecall?: boolean;
  /** Teto de voltas do agente (cada volta é uma chamada ao LLM). */
  readonly maxSteps?: number;
  readonly recallLimit?: number;
  readonly temperature?: number;
  readonly historyWindow?: number;
  readonly sampling?: Sampling;
  readonly speech?: SpeechPrompt;
  /**
   * Avisado quando a busca falha (banco ou embedder fora). O suspeito segue
   * sem lembranças: a memória é opcional, a resposta não.
   */
  readonly onKnowledgeError?: (error: unknown) => void;
}

/** O que o planejador preparou para o ator. */
export interface SuspectPlan {
  readonly clue: Clue | null;
  readonly knowledge: readonly KnowledgeSnippet[];
  readonly steps: readonly AgentStep[];
  /** Como o agente terminou: 'finished' é o esperado; os outros caem em "nenhuma pista". */
  readonly outcome: AgentOutcome<z.ZodType>['kind'];
}

/** Lembranças que vão ao ator, no máximo (cada uma custa tokens). */
const MAX_MEMORIES = 4;

/**
 * ADAPTER do port SuspectDialogue com um AGENTE planejador (Fase 5).
 *
 *   1. PLANEJAR (agente, temperatura 0): busca o que precisar com `lembrar`
 *      e termina com `decidir` (qual pista contar);
 *   2. ATUAR (temperatura ~0.7, streaming): a mesma fala da cadeia
 *      (`DEFAULT_SPEECH_PROMPT`), sem resumo de memória. O eval:agent mede só
 *      o passo 1 (planejar), então a versão da fala não muda a comparação.
 *
 * É uma alternativa à ChainedSuspectDialogue, comparada por eval
 * (pnpm eval:agent). Se o agente não terminar direito, a decisão segura é
 * "nenhuma pista": nunca revelar por engano.
 */
export class AgentSuspectDialogue implements SuspectDialogue {
  private readonly maxSteps: number;
  private readonly recallLimit: number;
  private readonly temperature: number;
  private readonly historyWindow: number;
  private readonly sampling: Sampling;
  private readonly speech: SpeechPrompt;

  constructor(
    private readonly llm: LlmClient,
    private readonly options: AgentSuspectDialogueOptions = {},
  ) {
    this.maxSteps = options.maxSteps ?? 4;
    this.recallLimit = options.recallLimit ?? 3;
    this.temperature = options.temperature ?? NPC_TEMPERATURE;
    this.historyWindow = options.historyWindow ?? NPC_HISTORY_WINDOW;
    this.sampling = options.sampling ?? NPC_SAMPLING;
    this.speech = options.speech ?? DEFAULT_SPEECH_PROMPT;
  }

  async respond(
    input: SuspectDialogueInput,
    options: SuspectDialogueOptions = {},
  ): Promise<SuspectDialogueOutput> {
    const plan = await this.plan(input, options.signal);
    const speech = await this.llm.generateObject({
      messages: this.speech.buildMessages(input, plan.clue, this.historyWindow, plan.knowledge),
      schema: speechSchema,
      trace: { step: 'speech', promptVersion: this.speech.version },
      temperature: this.temperature,
      sampling: this.sampling,
      maxTokens: SPEECH_MAX_TOKENS,
      onPartialJson: options.onAnswerDelta && fieldDeltas('fala', options.onAnswerDelta),
      signal: options.signal,
    });
    return {
      answer: speech.fala.trim(),
      emotion: speech.emocao,
      revealedClueId: plan.clue?.id ?? null,
    };
  }

  /** O passo 1, exposto para os evals medirem só o planejador. */
  async plan(input: SuspectDialogueInput, signal?: CancelSignal): Promise<SuspectPlan> {
    const { knowledge, alwaysRecall, onKnowledgeError } = this.options;
    // Falha de infraestrutura na busca = nenhuma lembrança, nunca a resposta inteira.
    const search = (question: string) =>
      knowledge!
        .search({
          caseId: input.caseId,
          suspectId: input.suspect.id,
          question,
          limit: this.recallLimit,
        })
        .catch((error: unknown) => {
          onKnowledgeError?.(error);
          return null;
        });
    const found = new Map<string, KnowledgeSnippet>();

    const tools: AgentTool[] = [];
    if (knowledge) {
      const lembrar: AgentTool<z.ZodObject<{ assunto: z.ZodString }>> = {
        name: 'lembrar',
        description: LEMBRAR_DESCRIPTION,
        parameters: z.object({ assunto: z.string().min(2).max(120) }),
        execute: async ({ assunto }) => {
          const snippets = await search(assunto);
          // O modelo "observa" a falha e segue para decidir, sem lembranças.
          if (!snippets) return 'Memória indisponível agora. Decida sem ela.';
          snippets.forEach((s) => found.set(s.id, s));
          return snippets.length > 0
            ? snippets.map((s) => `- ${s.title.split(' — ').at(-1)}: ${s.content}`).join('\n')
            : 'Nada encontrado na memória.';
        },
      };
      tools.push(lembrar);
    }

    const [outcome, baseline] = await Promise.all([
      runAgent({
        llm: this.llm,
        messages: buildPlannerMessages(input, knowledge !== undefined),
        tools,
        finish: {
          name: 'decidir',
          description: DECIDIR_DESCRIPTION,
          parameters: plannerDecisionSchema(input.knownClues.map((c) => c.id)),
        },
        maxSteps: this.maxSteps,
        temperature: 0,
        maxTokens: CLASSIFIER_MAX_TOKENS,
        signal,
      }),
      knowledge && alwaysRecall
        ? search(input.question).then((found) => found ?? [])
        : Promise.resolve([]),
    ]);

    const chosen = outcome.kind === 'finished' ? outcome.decision.pistaRevelada : PLANNER_NONE;
    // As buscas do agente primeiro (escolhidas por ele), depois a busca fixa.
    const memories = new Map(found);
    baseline.forEach((s) => memories.set(s.id, s));
    return {
      clue: input.knownClues.find((c) => c.id === chosen) ?? null,
      knowledge: [...memories.values()].slice(0, MAX_MEMORIES),
      steps: outcome.steps,
      outcome: outcome.kind,
    };
  }
}
