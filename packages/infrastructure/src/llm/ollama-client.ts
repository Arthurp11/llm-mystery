import { z } from 'zod';
import { LlmError, type GenerateObjectRequest, type LlmClient } from '@mystery/ai';
import { anySignal } from '../shared/abort.js';

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface OllamaClientOptions {
  /** Ex.: http://localhost:11434 (com ou sem "/" no fim) */
  readonly baseUrl: string;
  /** Ex.: qwen3:8b */
  readonly model: string;
  /** Tempo máximo por resposta. Um modelo local "frio" pode levar alguns segundos para carregar. */
  readonly timeoutMs: number;
  /** Injetável para testar sem rede (o mesmo truque do ApiClient do jogo). */
  readonly fetchFn?: FetchFn;
}

/** Uma resposta do /api/chat. No streaming, chega uma destas por linha, cada uma com um pedaço. */
const ChatChunkSchema = z.object({
  message: z.object({ content: z.string() }).optional(),
  done: z.boolean().optional(),
  error: z.string().optional(),
});

/**
 * ADAPTER do port LlmClient para o Ollama (LLM rodando nesta máquina).
 *
 * Usa o endpoint /api/chat com `format` = JSON Schema: o Ollama transforma o
 * schema numa GRAMÁTICA e só deixa o modelo gerar tokens que a respeitem
 * (decodificação restrita). Mesmo assim validamos com zod na volta:
 * nunca confie cegamente numa fronteira externa.
 *
 * Com `onPartialJson`, pede `stream: true`: o Ollama responde em NDJSON
 * (um JSON por linha), cada linha com o próximo pedaço do texto.
 */
export class OllamaClient implements LlmClient {
  private readonly fetchFn: FetchFn;
  private readonly chatUrl: string;

  constructor(private readonly options: OllamaClientOptions) {
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
    // Sem isso, "http://localhost:11434/" viraria "//api/chat" (404).
    this.chatUrl = `${options.baseUrl.replace(/\/+$/, '')}/api/chat`;
  }

  async generateObject<S extends z.ZodType>(
    request: GenerateObjectRequest<S>,
  ): Promise<z.infer<S>> {
    const { baseUrl } = this.options;
    const stream = request.onPartialJson !== undefined;
    let content: string;
    try {
      const res = await this.post(request, stream);
      content = stream
        ? await readStream(res, request.onPartialJson!)
        : contentOf(await res.json().catch(() => null));
    } catch (cause) {
      // Quem chamou desistiu (ex.: o jogador saiu): não é falha do Ollama.
      if (request.signal?.aborted) throw request.signal.reason;
      if (cause instanceof LlmError) throw cause;
      if (cause instanceof DOMException && cause.name === 'TimeoutError') {
        // Não é "fora do ar": o modelo demorou. Num servidor local, o motivo comum
        // é FILA (ele atende um pedido por vez) ou a máquina esquentando.
        throw new LlmError(`Ollama não respondeu em ${this.options.timeoutMs} ms`, { cause });
      }
      throw new LlmError(`Ollama inacessível em ${baseUrl}`, { cause });
    }
    return parseObject(content, request.schema);
  }

  private async post(request: GenerateObjectRequest<z.ZodType>, stream: boolean) {
    const { model, timeoutMs } = this.options;
    const timeout = AbortSignal.timeout(timeoutMs);
    const res = await this.fetchFn(this.chatUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: request.messages,
        format: z.toJSONSchema(request.schema),
        stream,
        // Modelos como o Qwen 3 "pensam em voz alta" antes de responder.
        // Para um NPC isso só aumenta a espera, então desligamos.
        think: false,
        options: {
          temperature: request.temperature,
          top_p: request.sampling?.topP,
          top_k: request.sampling?.topK,
          presence_penalty: request.sampling?.presencePenalty,
          num_predict: request.maxTokens,
        },
      }),
      // Para no que vier primeiro: o timeout desta chamada ou o cancelamento de
      // quem chamou. Vale para a resposta inteira, inclusive durante o streaming.
      signal: anySignal(timeout, request.signal),
    });
    if (!res.ok) {
      throw new LlmError(`Ollama respondeu ${res.status}: ${await res.text().catch(() => '')}`);
    }
    return res;
  }
}

/** Texto gerado, numa resposta sem streaming. */
function contentOf(json: unknown): string {
  const chunk = ChatChunkSchema.safeParse(json);
  if (!chunk.success || !chunk.data.message) {
    throw new LlmError('Resposta do Ollama em formato inesperado');
  }
  return chunk.data.message.content;
}

/**
 * Lê o NDJSON do streaming, juntando os pedaços e avisando a cada um.
 * Os bytes chegam em blocos que NÃO respeitam as linhas: uma linha pode vir
 * cortada ao meio, por isso guardamos o resto no `buffer` até o próximo bloco.
 */
async function readStream(res: Response, onPartial: (jsonSoFar: string) => void): Promise<string> {
  if (!res.body) throw new LlmError('Ollama não enviou o corpo do streaming');
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';

  const handleLine = (line: string) => {
    if (!line.trim()) return;
    let json: unknown;
    try {
      json = JSON.parse(line);
    } catch (cause) {
      throw new LlmError('Linha inválida no streaming do Ollama', { cause });
    }
    const chunk = ChatChunkSchema.safeParse(json);
    if (!chunk.success) throw new LlmError('Pedaço do streaming em formato inesperado');
    if (chunk.data.error) throw new LlmError(`Ollama: ${chunk.data.error}`);
    const piece = chunk.data.message?.content ?? '';
    if (piece) {
      content += piece;
      onPartial(content);
    }
  };

  for await (const bytes of res.body) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop()!; // a última pode estar incompleta
    lines.forEach(handleLine);
  }
  handleLine(buffer + decoder.decode());
  return content;
}

/** Valida o texto final: precisa ser JSON E respeitar o schema. */
function parseObject<S extends z.ZodType>(content: string, schema: S): z.infer<S> {
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch (cause) {
    // Causa comum: a resposta bateu no teto de tokens (`maxTokens`) e foi cortada no meio.
    throw new LlmError('O modelo não devolveu um JSON válido (cortado pelo teto de tokens?)', {
      cause,
    });
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new LlmError(`Resposta fora do schema: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
