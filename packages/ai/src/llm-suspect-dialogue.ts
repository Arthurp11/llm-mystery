import type {
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOptions,
  SuspectDialogueOutput,
} from '@mystery/application';
import type { LlmClient, Sampling } from './llm-client.js';
import {
  fieldDeltas,
  NPC_HISTORY_WINDOW,
  NPC_SAMPLING,
  NPC_TEMPERATURE,
  SPEECH_MAX_TOKENS,
} from './npc-defaults.js';
import { DEFAULT_SUSPECT_PROMPT, type SuspectPrompt } from './prompts/index.js';
import { suspectReplySchema } from './suspect-reply.js';

export interface LlmSuspectDialogueOptions {
  /** Criatividade da fala. Padrão: 0.7 (personalidade sem delírio). */
  readonly temperature?: number;
  /** Quantas perguntas anteriores entram no prompt. Padrão: 6. */
  readonly historyWindow?: number;
  /** Versão do prompt. Padrão: a mais recente (`DEFAULT_SUSPECT_PROMPT`). */
  readonly prompt?: SuspectPrompt;
  /** Ajustes de amostragem. Padrão: `NPC_SAMPLING`. */
  readonly sampling?: Sampling;
}

/**
 * ADAPTER do port SuspectDialogue que usa um LLM numa ÚNICA chamada
 * (prompts suspect-v1 a v3): o modelo decide a pista E atua ao mesmo tempo.
 * Mantido para comparação; o jogo usa o `ChainedSuspectDialogue`.
 *
 * Traduz a língua do jogo (suspeito, pergunta, pistas) para a do LLM
 * (mensagens, schema, temperatura) e de volta. Não sabe QUAL LLM é:
 * recebe um LlmClient (outro port). Por isso dá para testar sem rede.
 */
export class LlmSuspectDialogue implements SuspectDialogue {
  private readonly temperature: number;
  private readonly historyWindow: number;
  private readonly prompt: SuspectPrompt;
  private readonly sampling: Sampling;

  constructor(
    private readonly llm: LlmClient,
    options: LlmSuspectDialogueOptions = {},
  ) {
    this.temperature = options.temperature ?? NPC_TEMPERATURE;
    this.historyWindow = options.historyWindow ?? NPC_HISTORY_WINDOW;
    this.prompt = options.prompt ?? DEFAULT_SUSPECT_PROMPT;
    this.sampling = options.sampling ?? NPC_SAMPLING;
  }

  async respond(
    input: SuspectDialogueInput,
    options: SuspectDialogueOptions = {},
  ): Promise<SuspectDialogueOutput> {
    const reply = await this.llm.generateObject({
      messages: this.prompt.build(input, this.historyWindow),
      schema: suspectReplySchema(input.knownClues.map((c) => c.id)),
      trace: { step: 'speech', promptVersion: this.prompt.version },
      temperature: this.temperature,
      sampling: this.sampling,
      maxTokens: SPEECH_MAX_TOKENS,
      onPartialJson: options.onAnswerDelta && fieldDeltas('fala', options.onAnswerDelta),
    });
    // O schema já limita os ids, mas devolvemos o id do PRÓPRIO objeto Clue
    // (tipado como ClueId) em vez de confiar na string que veio do modelo.
    const revealed = input.knownClues.find((c) => c.id === reply.pistaRevelada);
    return {
      answer: reply.fala.trim(),
      emotion: reply.emocao,
      revealedClueId: revealed?.id ?? null,
    };
  }
}
