import type { z } from 'zod';
import type {
  ChatTurn,
  ChatWithToolsRequest,
  GenerateObjectRequest,
  LlmClient,
  LlmUsage,
  PrefillRequest,
  TraceTag,
} from '../llm-client.js';

/** Uma chamada ao LLM, como fica registrada no trace. */
export interface LlmSpan {
  readonly kind: 'llm';
  /** Agrupa as chamadas de uma mesma ação do jogador (ex.: uma pergunta = classificar + falar). */
  readonly traceId: string | null;
  readonly step: string;
  readonly promptVersion: string | null;
  readonly model: string;
  readonly operation: 'generateObject' | 'chatWithTools' | 'prefill';
  readonly startedAt: string;
  /** Tempo total, de quem chamou até a resposta inteira. */
  readonly ms: number;
  /** Tempo até o 1º pedaço (só com streaming): é o que o jogador sente. */
  readonly firstChunkMs: number | null;
  readonly usage: LlmUsage | null;
  readonly ok: boolean;
  readonly error: string | null;
}

/** Um guardrail que disparou. */
export interface GuardrailSpan {
  readonly kind: 'guardrail';
  readonly traceId: string | null;
  readonly at: string;
  readonly stage: 'input' | 'output';
  readonly rule: string;
  readonly suspectId: string;
}

export type Span = LlmSpan | GuardrailSpan;

/** PORT: para onde vão os traces (arquivo, console, Langfuse, OpenTelemetry...). */
export interface TraceSink {
  record(span: Span): void;
}

/**
 * DECORATOR de observabilidade: embrulha qualquer LlmClient e registra cada
 * chamada (etapa, versão do prompt, tokens, tempos, erro) sem mudar nada nela.
 * Quem usa o LlmClient nem sabe que está sendo observado.
 *
 * `currentTraceId` vem de fora (na API, o id do pedido HTTP): o pacote `ai`
 * não conhece HTTP nem o contexto assíncrono do Node.
 */
export class TracingLlmClient implements LlmClient {
  constructor(
    private readonly inner: LlmClient,
    private readonly sink: TraceSink,
    private readonly meta: {
      model: string;
      currentTraceId?: () => string | null;
      /** Relógio em ms (injetável nos testes). O pacote é puro: sem `performance` da plataforma. */
      now?: () => number;
    },
  ) {}

  generateObject<S extends z.ZodType>(request: GenerateObjectRequest<S>): Promise<z.infer<S>> {
    return this.observe('generateObject', request, (onUsage, onChunk) =>
      this.inner.generateObject({
        ...request,
        onUsage,
        onPartialJson:
          request.onPartialJson &&
          ((json: string) => {
            onChunk();
            request.onPartialJson!(json);
          }),
      }),
    );
  }

  chatWithTools(request: ChatWithToolsRequest): Promise<ChatTurn> {
    return this.observe('chatWithTools', request, (onUsage) =>
      this.inner.chatWithTools({ ...request, onUsage }),
    );
  }

  get prefill(): ((request: PrefillRequest) => Promise<void>) | undefined {
    const inner = this.inner.prefill?.bind(this.inner);
    if (!inner) return undefined; // sem cache no provedor: continua sem prefill
    return (request) =>
      this.observe('prefill', request, (onUsage) => inner({ ...request, onUsage }));
  }

  private async observe<T>(
    operation: LlmSpan['operation'],
    request: { trace?: TraceTag; onUsage?: (u: LlmUsage) => void },
    call: (onUsage: (u: LlmUsage) => void, onChunk: () => void) => Promise<T>,
  ): Promise<T> {
    const traceId = this.meta.currentTraceId?.() ?? null;
    const now = this.meta.now ?? Date.now;
    const t0 = now();
    const startedAt = new Date(t0);
    let usage: LlmUsage | null = null;
    let firstChunkMs: number | null = null;
    const finish = (error: unknown) =>
      this.sink.record({
        kind: 'llm',
        traceId,
        step: request.trace?.step ?? 'unknown',
        promptVersion: request.trace?.promptVersion ?? null,
        model: this.meta.model,
        operation,
        startedAt: startedAt.toISOString(),
        ms: Math.round(now() - t0),
        firstChunkMs,
        usage,
        ok: error === null,
        error: error === null ? null : error instanceof Error ? error.message : String(error),
      });

    try {
      const result = await call(
        (u) => {
          usage = u;
          request.onUsage?.(u); // quem chamou também pode querer o custo
        },
        () => {
          firstChunkMs ??= Math.round(now() - t0);
        },
      );
      finish(null);
      return result;
    } catch (error) {
      finish(error);
      throw error;
    }
  }
}
