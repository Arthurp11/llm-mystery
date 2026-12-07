import type {
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOptions,
  SuspectDialogueOutput,
  SuspectWarmUpInput,
} from '@mystery/application';
import { LlmError } from '@mystery/ai';
import { anySignal } from '../shared/abort.js';

export interface FallbackOptions {
  /** Avisado a cada falha do principal (para registrar no log). */
  readonly onFallback?: (error: unknown) => void;
  /**
   * PRAZO TOTAL do principal. A cadeia faz duas chamadas ao LLM em sequência;
   * sem um prazo único, o jogador poderia esperar o timeout de CADA uma.
   */
  readonly timeoutMs?: number;
}

/**
 * DECORATOR com plano B: tenta o diálogo principal (LLM) e, se o LLM falhar
 * (Ollama desligado, timeout, resposta inválida), usa o reserva (roteiro fixo).
 *
 * O jogo nunca quebra por causa da IA. E, como é só mais uma implementação
 * do mesmo port, nem o caso de uso nem o domínio sabem que isso existe.
 *
 * O plano B cobre SÓ falhas do LLM. Um bug no nosso código (ex.: TypeError ao
 * montar o prompt) é relançado: escondê-lo atrás do roteiro faria o jogo
 * "funcionar" com o LLM quebrado em todo pedido, sem ninguém perceber.
 */
export class FallbackSuspectDialogue implements SuspectDialogue {
  constructor(
    private readonly primary: SuspectDialogue,
    private readonly fallback: SuspectDialogue,
    private readonly options: FallbackOptions = {},
  ) {}

  async respond(
    input: SuspectDialogueInput,
    options: SuspectDialogueOptions = {},
  ): Promise<SuspectDialogueOutput> {
    const { timeoutMs, onFallback } = this.options;
    const deadline = timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs);
    const signal = anySignal(options.signal, deadline);

    try {
      return await this.primary.respond(input, { ...options, signal });
    } catch (error) {
      // Quem chamou desistiu (o jogador saiu): não há para quem responder.
      if (options.signal?.aborted) throw error;
      const timedOut = deadline?.aborted === true;
      if (!timedOut && !(error instanceof LlmError)) throw error;

      // O LLM pode ter falhado NO MEIO do streaming, depois de mandar alguns pedaços.
      // Tudo bem: a resposta final (a do roteiro) é a que vale, e quem exibe
      // troca a prévia pelo texto final.
      onFallback?.(
        timedOut
          ? new LlmError(`Diálogo passou do prazo de ${timeoutMs} ms`, { cause: error })
          : error,
      );
      return this.fallback.respond(input, options);
    }
  }

  /**
   * Aquecer é só otimização: se o LLM falhar aqui, não há plano B a acionar
   * (a pergunta, quando vier, cai no roteiro normalmente). Como no `respond`,
   * só falhas do LLM são engolidas; bugs nossos sobem.
   */
  async warmUp(input: SuspectWarmUpInput): Promise<void> {
    try {
      await this.primary.warmUp?.(input);
    } catch (error) {
      if (!(error instanceof LlmError)) throw error;
    }
  }
}
