import { z } from 'zod';
import { LlmError, type Embedder } from '@mystery/ai';

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface OllamaEmbedderOptions {
  readonly baseUrl: string;
  /** Ex.: qwen3-embedding:0.6b */
  readonly model: string;
  readonly timeoutMs: number;
  /** Como formatar a PERGUNTA (modelos assimétricos). Sem isso, vai como veio. */
  readonly formatQuery?: (question: string) => string;
  /** Quantos textos por pedido (a ingestão manda muitos de uma vez). */
  readonly batchSize?: number;
  readonly fetchFn?: FetchFn;
}

const EmbedResponseSchema = z.object({ embeddings: z.array(z.array(z.number())) });

/** ADAPTER do port Embedder para o endpoint /api/embed do Ollama. */
export class OllamaEmbedder implements Embedder {
  readonly model: string;
  private readonly url: string;
  private readonly fetchFn: FetchFn;

  constructor(private readonly options: OllamaEmbedderOptions) {
    this.model = options.model;
    this.url = `${options.baseUrl.replace(/\/+$/, '')}/api/embed`;
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  }

  async embed(texts: readonly string[], kind: 'query' | 'document'): Promise<number[][]> {
    const { formatQuery, batchSize = 32 } = this.options;
    const inputs = kind === 'query' && formatQuery ? texts.map(formatQuery) : [...texts];
    const vectors: number[][] = [];
    for (let i = 0; i < inputs.length; i += batchSize) {
      vectors.push(...(await this.embedBatch(inputs.slice(i, i + batchSize))));
    }
    return vectors;
  }

  private async embedBatch(input: string[]): Promise<number[][]> {
    let res: Response;
    try {
      res = await this.fetchFn(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: this.model, input }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (cause) {
      throw new LlmError(`Ollama (embeddings) inacessível ou lento demais: ${String(cause)}`, {
        cause,
      });
    }
    if (!res.ok) {
      throw new LlmError(
        `Ollama (embeddings) respondeu ${res.status}: ${await res.text().catch(() => '')}`,
      );
    }
    const parsed = EmbedResponseSchema.safeParse(await res.json().catch(() => null));
    if (!parsed.success || parsed.data.embeddings.length !== input.length) {
      throw new LlmError('Resposta de embeddings em formato inesperado');
    }
    return parsed.data.embeddings;
  }
}
