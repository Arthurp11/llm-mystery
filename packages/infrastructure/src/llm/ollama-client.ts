import { z } from 'zod';
import {
  LlmError,
  type ChatTurn,
  type ChatWithToolsRequest,
  type GenerateObjectRequest,
  type LlmClient,
  type LlmUsage,
  type LlmMessage,
  type PrefillRequest,
  type ToolDefinition,
} from '@mystery/ai';
import type { CancelSignal } from '@mystery/application';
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
  /** Métricas de cada chamada, como o Ollama as reporta (para medir latência). */
  readonly onUsage?: (usage: OllamaUsage) => void;
}

/**
 * Para onde foi o tempo de uma chamada. O modelo trabalha em duas fases:
 * LER o prompt (prefill, rápido por token) e GERAR a resposta (decode, um
 * token por vez).
 *
 * ATENÇÃO: `promptTokens` é o tamanho do prompt INTEIRO, mesmo a parte que o
 * Ollama reaproveitou do cache de prefixo (medido: o log interno mostra 125
 * lidos, a API devolve 485). O efeito do cache aparece em `promptMs`.
 */
export type OllamaUsage = LlmUsage;

/** Uma resposta do /api/chat. No streaming, chega uma destas por linha, cada uma com um pedaço. */
const ChatChunkSchema = z.object({
  message: z.object({ content: z.string() }).optional(),
  done: z.boolean().optional(),
  error: z.string().optional(),
  // Só na última linha (done: true). Durações em nanossegundos.
  prompt_eval_count: z.number().optional(),
  prompt_eval_duration: z.number().optional(),
  eval_count: z.number().optional(),
  eval_duration: z.number().optional(),
  load_duration: z.number().optional(),
});
type ChatChunk = z.infer<typeof ChatChunkSchema>;

const ms = (ns = 0) => ns / 1e6;
const usageOf = (c: ChatChunk): OllamaUsage => ({
  promptTokens: c.prompt_eval_count ?? 0,
  promptMs: ms(c.prompt_eval_duration),
  outputTokens: c.eval_count ?? 0,
  outputMs: ms(c.eval_duration),
  loadMs: ms(c.load_duration),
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
    const stream = request.onPartialJson !== undefined;
    let content: string;
    try {
      const res = await this.post(
        {
          messages: toOllamaMessages(request.messages),
          format: z.toJSONSchema(request.schema),
          stream,
          options: {
            temperature: request.temperature,
            top_p: request.sampling?.topP,
            top_k: request.sampling?.topK,
            presence_penalty: request.sampling?.presencePenalty,
            num_predict: request.maxTokens,
          },
        },
        request.signal,
      );
      content = stream
        ? await readStream(res, request.onPartialJson!, this.usageReporter(request))
        : contentOf(await res.json().catch(() => null), this.usageReporter(request));
    } catch (cause) {
      throw this.failure(cause, request.signal);
    }
    return parseObject(content, request.schema);
  }

  /**
   * TOOL CALLING: manda as ferramentas no campo `tools` e devolve os pedidos
   * (`message.tool_calls`). Sem `format` aqui: a gramática do JSON impediria o
   * modelo de pedir ferramentas. A decisão final vira uma ferramenta (ver runAgent).
   */
  async chatWithTools(request: ChatWithToolsRequest): Promise<ChatTurn> {
    let json: unknown;
    try {
      const res = await this.post(
        {
          messages: toOllamaMessages(request.messages),
          tools: request.tools.map(toOllamaTool),
          stream: false,
          options: { temperature: request.temperature, num_predict: request.maxTokens },
        },
        request.signal,
      );
      json = await res.json().catch(() => null);
    } catch (cause) {
      throw this.failure(cause, request.signal);
    }
    const chunk = ChatChunkSchema.safeParse(json);
    if (chunk.success) this.usageReporter(request)(chunk.data);
    return turnOf(json);
  }

  /** Avisa o uso ao callback do cliente (todas as chamadas) e ao do pedido (só esta). */
  private usageReporter(request: { onUsage?: (usage: LlmUsage) => void }) {
    return (chunk: ChatChunk) => {
      if (!chunk.done) return;
      const usage = usageOf(chunk);
      this.options.onUsage?.(usage);
      request.onUsage?.(usage);
    };
  }

  /**
   * LER SEM RESPONDER: manda as mensagens e pede só 1 token (o mínimo que o
   * Ollama aceita gerar). Ele lê o prompt inteiro e guarda no cache de prefixo;
   * o próximo pedido que começar igual pula essa leitura. Sem `format`: a
   * gramática do JSON não muda o prompt, só a geração, que aqui não interessa.
   */
  async prefill(request: PrefillRequest): Promise<void> {
    try {
      const res = await this.post(
        {
          messages: toOllamaMessages(request.messages),
          stream: false,
          options: { num_predict: 1 },
        },
        request.signal,
      );
      const chunk = ChatChunkSchema.safeParse(await res.json().catch(() => null));
      if (chunk.success) this.usageReporter(request)(chunk.data);
    } catch (cause) {
      throw this.failure(cause, request.signal);
    }
  }

  /** Traduz qualquer falha para a língua do port (LlmError), menos o cancelamento. */
  private failure(cause: unknown, signal?: CancelSignal): unknown {
    // Quem chamou desistiu (ex.: o jogador saiu): não é falha do Ollama.
    if (signal?.aborted) return signal.reason;
    if (cause instanceof LlmError) return cause;
    if (cause instanceof DOMException && cause.name === 'TimeoutError') {
      // Não é "fora do ar": o modelo demorou. Num servidor local, o motivo comum
      // é FILA (ele atende um pedido por vez) ou a máquina esquentando.
      return new LlmError(`Ollama não respondeu em ${this.options.timeoutMs} ms`, { cause });
    }
    return new LlmError(`Ollama inacessível em ${this.options.baseUrl}`, { cause });
  }

  private async post(body: Record<string, unknown>, signal?: CancelSignal) {
    const { model, timeoutMs } = this.options;
    const timeout = AbortSignal.timeout(timeoutMs);
    const res = await this.fetchFn(this.chatUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        // Modelos como o Qwen 3 "pensam em voz alta" antes de responder.
        // Para um NPC isso só aumenta a espera, então desligamos.
        think: false,
        ...body,
      }),
      // Para no que vier primeiro: o timeout desta chamada ou o cancelamento de
      // quem chamou. Vale para a resposta inteira, inclusive durante o streaming.
      signal: anySignal(timeout, signal),
    });
    if (!res.ok) {
      throw new LlmError(`Ollama respondeu ${res.status}: ${await res.text().catch(() => '')}`);
    }
    return res;
  }
}

/** JSON Schema do zod, sem o campo "$schema" (só metadado, ruído para o modelo). */
function jsonSchemaOf(schema: z.ZodType): Record<string, unknown> {
  const { $schema, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  void $schema;
  return rest;
}

function toOllamaTool(tool: ToolDefinition) {
  return {
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: jsonSchemaOf(tool.parameters),
    },
  };
}

/** As nossas mensagens no formato do Ollama (tool_calls, tool_name). */
function toOllamaMessages(messages: readonly LlmMessage[]) {
  return messages.map((m) => {
    if (m.role === 'tool') return { role: 'tool', tool_name: m.toolName, content: m.content };
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: m.content,
        tool_calls: m.toolCalls.map((c) => ({
          // O Ollama exige um OBJETO aqui. Se o modelo mandou JSON quebrado (que
          // guardamos como texto, para o zod recusar e o modelo corrigir), devolver
          // o texto faria o Ollama recusar a conversa inteira (400).
          function: { name: c.name, arguments: isRecord(c.arguments) ? c.arguments : {} },
        })),
      };
    }
    return { role: m.role, content: m.content };
  });
}

const ToolTurnSchema = z.object({
  message: z.object({
    content: z.string().default(''),
    tool_calls: z
      .array(z.object({ function: z.object({ name: z.string(), arguments: z.unknown() }) }))
      .optional(),
  }),
});

/** Uma vez do modelo com ferramentas. Os argumentos às vezes vêm como texto JSON. */
function turnOf(json: unknown): ChatTurn {
  const parsed = ToolTurnSchema.safeParse(json);
  if (!parsed.success) throw new LlmError('Resposta do Ollama (ferramentas) em formato inesperado');
  const { content, tool_calls = [] } = parsed.data.message;
  return {
    content,
    toolCalls: tool_calls.map(({ function: f }) => ({
      name: f.name,
      arguments: typeof f.arguments === 'string' ? parseLoose(f.arguments) : f.arguments,
    })),
  };
}

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

/** JSON em texto; se não for JSON válido, deixa o texto (o zod do agente recusa e avisa o modelo). */
function parseLoose(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Texto gerado, numa resposta sem streaming. */
function contentOf(json: unknown, onDone: (chunk: ChatChunk) => void): string {
  const chunk = ChatChunkSchema.safeParse(json);
  if (!chunk.success || !chunk.data.message) {
    throw new LlmError('Resposta do Ollama em formato inesperado');
  }
  onDone(chunk.data);
  return chunk.data.message.content;
}

/**
 * Lê o NDJSON do streaming, juntando os pedaços e avisando a cada um.
 * Os bytes chegam em blocos que NÃO respeitam as linhas: uma linha pode vir
 * cortada ao meio, por isso guardamos o resto no `buffer` até o próximo bloco.
 */
async function readStream(
  res: Response,
  onPartial: (jsonSoFar: string) => void,
  onDone: (chunk: ChatChunk) => void,
): Promise<string> {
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
    onDone(chunk.data);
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
