import type {
  CancelSignal,
  KnowledgeBase,
  KnowledgeSnippet,
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOptions,
  SuspectDialogueOutput,
} from '@mystery/application';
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
  DEFAULT_REVEAL_PROMPT,
  DEFAULT_SPEECH_PROMPT,
  type RevealPrompt,
  type SpeechPrompt,
} from './prompts/chained/index.js';
import { speechSchema } from './prompts/chained/speech-v1.js';

export interface ChainedSuspectDialogueOptions {
  /** Criatividade da FALA (a classificação usa sempre 0). Padrão: `NPC_TEMPERATURE`. */
  readonly temperature?: number;
  readonly historyWindow?: number;
  readonly sampling?: Sampling;
  /** Versão do classificador de pistas. Padrão: `DEFAULT_REVEAL_PROMPT`. */
  readonly reveal?: RevealPrompt;
  /** Versão do prompt de fala. Padrão: `DEFAULT_SPEECH_PROMPT`. */
  readonly speech?: SpeechPrompt;
  /** A memória dos suspeitos (RAG). Sem ela, o suspeito só sabe o que está no prompt. */
  readonly knowledge?: KnowledgeBase;
  /** Quantos trechos de conhecimento vão ao prompt. Cada um custa tokens (e tempo). */
  readonly knowledgeLimit?: number;
}

/**
 * ADAPTER do port SuspectDialogue com ENCADEAMENTO DE PROMPTS (prompt chaining).
 *
 * Em vez de pedir tudo numa chamada só (atuar + guardar segredo + decidir a
 * pista + não repetir), dividimos em duas tarefas mais simples:
 *
 *   1. classificar (temperatura 0): a pergunta toca em qual pista? → id ou null
 *      (ao mesmo tempo, se houver KnowledgeBase: buscar o que o suspeito sabe)
 *   2. atuar (temperatura ~0.7, com streaming): falar, já sabendo o que contar
 *
 * Custa uma chamada a mais (curta), mas um modelo pequeno acerta muito mais
 * cada tarefa isolada. O porquê está em docs/LIMITACOES.md.
 */
export class ChainedSuspectDialogue implements SuspectDialogue {
  private readonly temperature: number;
  private readonly historyWindow: number;
  private readonly sampling: Sampling;
  private readonly reveal: RevealPrompt;
  private readonly speech: SpeechPrompt;
  private readonly knowledge?: KnowledgeBase;
  private readonly knowledgeLimit: number;

  constructor(
    private readonly llm: LlmClient,
    options: ChainedSuspectDialogueOptions = {},
  ) {
    this.temperature = options.temperature ?? NPC_TEMPERATURE;
    this.historyWindow = options.historyWindow ?? NPC_HISTORY_WINDOW;
    this.sampling = options.sampling ?? NPC_SAMPLING;
    this.reveal = options.reveal ?? DEFAULT_REVEAL_PROMPT;
    this.speech = options.speech ?? DEFAULT_SPEECH_PROMPT;
    this.knowledge = options.knowledge;
    this.knowledgeLimit = options.knowledgeLimit ?? 3;
  }

  async respond(
    input: SuspectDialogueInput,
    options: SuspectDialogueOptions = {},
  ): Promise<SuspectDialogueOutput> {
    // Classificar e lembrar são INDEPENDENTES: rodam ao mesmo tempo.
    // A espera total é a da mais lenta, não a soma das duas.
    const [clue, knowledge] = await Promise.all([
      this.decideClue(input, options.signal),
      this.recall(input),
    ]);
    const speech = await this.llm.generateObject({
      messages: this.speech.buildMessages(input, clue, this.historyWindow, knowledge),
      schema: speechSchema,
      temperature: this.temperature,
      sampling: this.sampling,
      maxTokens: SPEECH_MAX_TOKENS,
      onPartialJson: options.onAnswerDelta && fieldDeltas('fala', options.onAnswerDelta),
      signal: options.signal,
    });
    return { answer: speech.fala.trim(), emotion: speech.emocao, revealedClueId: clue?.id ?? null };
  }

  /** RAG: o que ESTE suspeito sabe sobre a pergunta (a permissão é da KnowledgeBase). */
  private async recall(input: SuspectDialogueInput): Promise<readonly KnowledgeSnippet[]> {
    if (!this.knowledge) return [];
    return this.knowledge.search({
      caseId: input.caseId,
      suspectId: input.suspect.id,
      question: input.question,
      limit: this.knowledgeLimit,
    });
  }

  /** Passo 1. Sem pistas para contar, nem chama o modelo. */
  private async decideClue(input: SuspectDialogueInput, signal?: CancelSignal) {
    if (input.knownClues.length === 0) return null;
    const result = await this.llm.generateObject({
      messages: this.reveal.buildMessages(input),
      schema: this.reveal.schema(input.knownClues.map((c) => c.id)),
      temperature: 0, // classificação: queremos a MESMA resposta para a mesma pergunta
      maxTokens: CLASSIFIER_MAX_TOKENS,
      signal,
    });
    const chosen = this.reveal.pick(result);
    return input.knownClues.find((c) => c.id === chosen) ?? null;
  }
}
