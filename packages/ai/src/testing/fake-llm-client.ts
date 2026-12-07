import type { z } from 'zod';
import {
  LlmError,
  type ChatTurn,
  type ChatWithToolsRequest,
  type GenerateObjectRequest,
  type LlmClient,
  type PrefillRequest,
} from '../llm-client.js';

/**
 * TEST DOUBLE do LlmClient: devolve respostas pré-definidas e guarda os pedidos,
 * para o teste conferir o que foi enviado ao "modelo" (prompt, schema, temperatura).
 */
export class FakeLlmClient implements LlmClient {
  readonly requests: GenerateObjectRequest<z.ZodType>[] = [];
  /** Os pedidos com ferramentas, com uma CÓPIA das mensagens (o agente continua mexendo na lista). */
  readonly toolRequests: ChatWithToolsRequest[] = [];
  /** O que foi mandado "ler sem responder" (aquecimento do cache). */
  readonly prefills: PrefillRequest[] = [];

  constructor(
    private readonly replies: unknown[],
    /** Vezes roteirizadas do modelo no tool calling, na ordem. */
    private readonly turns: ChatTurn[] = [],
  ) {}

  async prefill(request: PrefillRequest): Promise<void> {
    this.prefills.push(request);
  }

  async chatWithTools(request: ChatWithToolsRequest): Promise<ChatTurn> {
    this.toolRequests.push({ ...request, messages: [...request.messages] });
    const next = this.turns.shift();
    if (!next) throw new LlmError('FakeLlmClient: sem vezes roteirizadas');
    return next;
  }

  async generateObject<S extends z.ZodType>(
    request: GenerateObjectRequest<S>,
  ): Promise<z.infer<S>> {
    this.requests.push(request);
    const next = this.replies.shift();
    if (next === undefined) throw new LlmError('FakeLlmClient: sem respostas');
    if (request.onPartialJson) {
      // Simula o streaming: entrega o JSON em pedaços de 5 caracteres, como tokens.
      const json = JSON.stringify(next);
      for (let end = 5; end < json.length + 5; end += 5) request.onPartialJson(json.slice(0, end));
    }
    // Valida como um provedor de verdade faria: resposta fora do schema = erro.
    const parsed = request.schema.safeParse(next);
    if (!parsed.success) throw new LlmError('FakeLlmClient: resposta fora do schema');
    return parsed.data;
  }
}
