import type {
  CancelSignal,
  KnowledgeBase,
  KnowledgeSnippet,
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOptions,
  SuspectDialogueOutput,
  SuspectWarmUpInput,
} from '@mystery/application';
import type { LlmClient, Sampling } from './llm-client.js';
import type { ConversationMemory } from './memory/conversation-memory.js';
import { Cancellation } from './shared/cancellation.js';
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
  /**
   * MEMÓRIA DE LONGO PRAZO: as trocas antigas viram um resumo e só as
   * `recentTurns` últimas vão literais. Sem ela, vai a janela literal inteira.
   */
  readonly memory?: ConversationMemory;
  /** Quantas trocas vão literais quando há resumo (pelo menos 1). Padrão: 2. */
  readonly recentTurns?: number;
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
  private readonly memory?: ConversationMemory;
  private readonly recentTurns: number;
  /**
   * Aquecimentos em andamento, por caso + suspeito (no máximo um de cada).
   * O caso entra na chave: Loki está em mais de um caso, com outra história em cada.
   */
  private readonly warming = new Map<
    string,
    { key: string; work: Promise<void>; cancel: Cancellation }
  >();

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
    this.memory = options.memory;
    this.recentTurns = options.recentTurns ?? 2;
    // slice(0, -0) é slice(0, 0): com 0, a memória seria desligada sem aviso.
    if (!Number.isInteger(this.recentTurns) || this.recentTurns < 1) {
      throw new RangeError(`recentTurns precisa ser um inteiro >= 1 (veio ${this.recentTurns})`);
    }
  }

  async respond(
    input: SuspectDialogueInput,
    options: SuspectDialogueOptions = {},
  ): Promise<SuspectDialogueOutput> {
    // Pergunta nova tem prioridade: o que não serve a ela sai da fila do modelo.
    this.memory?.cancelPending();
    // O aquecimento DESTE suspeito fica: é a mesma leitura de que a pergunta precisa.
    this.cancelWarmUps({ except: slotOf(input) });
    // Classificar e lembrar são INDEPENDENTES: rodam ao mesmo tempo.
    // A espera total é a da mais lenta, não a soma das duas.
    const [clue, knowledge] = await Promise.all([
      this.decideClue(input, options.signal),
      this.recall(input),
    ]);
    const { summary, window } = this.historyContext(input);

    const speech = await this.llm.generateObject({
      messages: this.speech.buildMessages(input, clue, window, knowledge, summary),
      schema: speechSchema,
      trace: { step: 'speech', promptVersion: this.speech.version },
      temperature: this.temperature,
      sampling: this.sampling,
      maxTokens: SPEECH_MAX_TOKENS,
      onPartialJson: options.onAnswerDelta && fieldDeltas('fala', options.onAnswerDelta),
      signal: options.signal,
    });
    const answer = speech.fala.trim();
    // Jogador saiu? A troca não será gravada: não gaste o modelo resumindo-a.
    if (!options.signal?.aborted) this.prepareMemory(input, answer);
    return { answer, emotion: speech.emocao, revealedClueId: clue?.id ?? null };
  }

  /**
   * AQUECER: o jogador abriu a conversa. O modelo já lê a parte dos dois prompts
   * que não depende da pergunta (o fixo e o histórico) e guarda no cache de
   * prefixo. Quando a pergunta chegar, só o resto (lembranças, tarefa) é lido.
   * Sem cache no provedor (`prefill`), não há o que adiantar.
   */
  async warmUp(input: SuspectWarmUpInput): Promise<void> {
    const prefill = this.llm.prefill?.bind(this.llm);
    if (!prefill) return;

    // O jogador abriu OUTRA conversa: o aquecimento anterior não serve mais.
    const slot = slotOf(input);
    this.cancelWarmUps({ except: slot });
    const key = JSON.stringify([slot, input.history.length]);
    const running = this.warming.get(slot);
    if (running?.key === key) return running.work; // o mesmo já está a caminho
    running?.cancel.abort(new Error('Aquecimento substituído.'));

    const { summary, window } = this.historyContext(input);
    const prompts = [
      // O classificador só roda se o suspeito tiver pistas (ver decideClue).
      input.knownClues.length > 0 ? this.reveal.buildWarmUp?.(input) : undefined,
      this.speech.buildWarmUp?.(input, window, summary),
    ];
    const cancel = new Cancellation();
    const work = (async () => {
      for (const messages of prompts) {
        if (messages && !cancel.aborted) {
          await prefill({ messages, signal: cancel, trace: { step: 'warmup' } });
        }
      }
    })()
      .catch((error: unknown) => {
        if (!cancel.aborted) throw error; // cancelar não é falha
      })
      .finally(() => {
        if (this.warming.get(slot)?.cancel === cancel) {
          this.warming.delete(slot);
        }
      });
    this.warming.set(slot, { key, work, cancel });
    return work;
  }

  private cancelWarmUps({ except }: { except: string }) {
    for (const [slot, { cancel }] of this.warming) {
      if (slot === except) continue;
      cancel.abort(new Error('Aquecimento cancelado: o jogador mudou de conversa.'));
      this.warming.delete(slot);
    }
  }

  /**
   * Quanto do histórico vai literal. Com o resumo das trocas antigas pronto
   * (memória), só as últimas; sem ele, a janela de sempre. O aquecimento usa a
   * MESMA conta: se divergir, o texto aquecido deixa de ser o começo do real.
   */
  private historyContext(input: SuspectWarmUpInput) {
    const older = input.history.slice(0, -this.recentTurns);
    const summary = older.length > 0 ? (this.memory?.lookup(input.suspect, older) ?? null) : null;
    return { summary, window: summary ? this.recentTurns : this.historyWindow };
  }

  /**
   * Depois de responder, já prepara o resumo que a PRÓXIMA pergunta vai usar,
   * enquanto o jogador lê. Sem `await`: não atrasa esta resposta.
   */
  private prepareMemory(input: SuspectDialogueInput, answer: string) {
    if (!this.memory) return;
    const next = [...input.history, { question: input.question, answer }];
    const older = next.slice(0, -this.recentTurns);
    if (older.length > 0) void this.memory.prepare(input.suspect, older);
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
      trace: { step: 'reveal', promptVersion: this.reveal.version },
    });
    const chosen = this.reveal.pick(result);
    return input.knownClues.find((c) => c.id === chosen) ?? null;
  }
}

/** Vaga de aquecimento: o mesmo suspeito em outro caso é outra conversa. */
function slotOf(input: { caseId: string; suspect: { id: string } }): string {
  return `${input.caseId}/${input.suspect.id}`;
}
