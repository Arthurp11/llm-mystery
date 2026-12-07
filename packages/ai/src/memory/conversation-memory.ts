import type { CancelSignal } from '@mystery/application';
import type { Interrogation, Suspect } from '@mystery/domain';
import type { LlmClient } from '../llm-client.js';
import { buildSummaryMessages, summarySchema } from '../prompts/memory/summary-v1.js';

type Exchange = Pick<Interrogation, 'question' | 'answer'>;

export interface ConversationMemoryOptions {
  /** Quantos resumos guardar (os mais antigos saem primeiro). */
  readonly maxEntries?: number;
  /** Avisado quando um resumo falha (o jogo segue com o histórico literal). */
  readonly onError?: (error: unknown) => void;
}

/**
 * MEMÓRIA DE LONGO PRAZO: resumos das trocas antigas de cada conversa.
 *
 * Duas ideias:
 *
 * 1. FORA DA ESPERA do jogador. O resumo é preparado DEPOIS de uma resposta
 *    (`prepare`), enquanto o jogador lê e digita. Na pergunta seguinte, ele
 *    já está pronto (`lookup`). Se não estiver, quem chama usa o histórico
 *    literal, como antes.
 *
 *    Mas o Ollama local atende UM pedido por vez: um resumo ainda rodando
 *    faria a próxima pergunta esperar na fila. Por isso, quando chega uma
 *    pergunta nova, quem chama cancela os resumos pendentes
 *    (`cancelPending`): a pergunta tem prioridade, e o resumo é refeito
 *    depois dela. Assim o jogador nunca espera pelo resumo.
 *
 * 2. ENDEREÇADA POR CONTEÚDO. A chave é o próprio texto das trocas resumidas.
 *    Não precisa saber de qual investigação é, nem de tabela nova: as mesmas
 *    trocas sempre dão o mesmo resumo. (Fica em memória: reiniciar a API perde
 *    os resumos, e eles são refeitos na próxima resposta.)
 */
export class ConversationMemory {
  private readonly summaries = new Map<string, string>();
  private readonly inFlight = new Map<string, { work: Promise<void>; cancel: Cancellation }>();
  private readonly maxEntries: number;

  constructor(
    private readonly llm: LlmClient,
    private readonly options: ConversationMemoryOptions = {},
  ) {
    this.maxEntries = options.maxEntries ?? 500;
  }

  /** O resumo destas trocas, se já estiver pronto. Nunca espera. */
  lookup(suspect: Pick<Suspect, 'id'>, exchanges: readonly Exchange[]): string | null {
    return this.summaries.get(keyOf(suspect, exchanges)) ?? null;
  }

  /** Prepara o resumo em segundo plano. A promessa existe para testes e evals esperarem. */
  prepare(suspect: Pick<Suspect, 'id' | 'name'>, exchanges: readonly Exchange[]): Promise<void> {
    const key = keyOf(suspect, exchanges);
    if (this.summaries.has(key)) return Promise.resolve();
    const running = this.inFlight.get(key);
    if (running) return running.work;

    const cancel = new Cancellation();
    const work = this.llm
      .generateObject({
        messages: buildSummaryMessages(suspect, exchanges),
        schema: summarySchema,
        temperature: 0, // resumo: fiel, não criativo
        maxTokens: 250,
        signal: cancel,
      })
      .then(({ resumo }) => {
        if (!cancel.aborted) this.store(key, resumo.trim());
      })
      .catch((error: unknown) => {
        if (!cancel.aborted) this.options.onError?.(error); // cancelar não é erro
      })
      .finally(() => {
        if (this.inFlight.get(key)?.cancel === cancel) this.inFlight.delete(key);
      });
    this.inFlight.set(key, { work, cancel });
    return work;
  }

  /**
   * Cancela os resumos em andamento, para liberar o modelo a uma pergunta nova.
   * Os cancelados não viram resumo; o próximo `prepare` recomeça do zero.
   */
  cancelPending(): void {
    for (const [key, { cancel }] of this.inFlight) {
      cancel.abort(new Error('Resumo cancelado: chegou uma pergunta nova.'));
      this.inFlight.delete(key);
    }
  }

  /** Espera os resumos em andamento (para evals e testes). */
  async settled(): Promise<void> {
    await Promise.all([...this.inFlight.values()].map((f) => f.work));
  }

  private store(key: string, summary: string) {
    this.summaries.set(key, summary);
    if (this.summaries.size > this.maxEntries) {
      // Map guarda a ordem de inserção: o primeiro é o mais antigo.
      this.summaries.delete(this.summaries.keys().next().value!);
    }
  }
}

/**
 * Um CancelSignal feito à mão. O pacote `ai` é puro (sem `AbortController`,
 * que é da plataforma), mas só precisa da FORMA do port; a infraestrutura a
 * converte num AbortSignal de verdade para o `fetch`.
 */
class Cancellation implements CancelSignal {
  aborted = false;
  reason: unknown = undefined;
  private listeners: (() => void)[] = [];

  throwIfAborted(): void {
    if (this.aborted) throw this.reason;
  }

  addEventListener(_type: 'abort', listener: () => void): void {
    this.listeners.push(listener);
  }

  abort(reason: unknown): void {
    if (this.aborted) return;
    this.aborted = true;
    this.reason = reason;
    this.listeners.splice(0).forEach((listener) => listener());
  }
}

const keyOf = (suspect: Pick<Suspect, 'id'>, exchanges: readonly Exchange[]) =>
  JSON.stringify([suspect.id, exchanges.map((t) => [t.question, t.answer])]);
