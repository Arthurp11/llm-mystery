import { z } from 'zod';
import type { CancelSignal } from '@mystery/application';
import type { LlmClient, LlmMessage, ToolCall, ToolDefinition } from '../llm-client.js';

/** Uma ferramenta que o agente pode usar: a definição (para o modelo) + a execução (nossa). */
export interface AgentTool<S extends z.ZodType = z.ZodType> extends ToolDefinition {
  readonly parameters: S;
  /** O texto devolvido é o que o modelo "observa". Erros de infraestrutura devem ser tratados aqui. */
  execute(args: z.infer<S>): Promise<string>;
}

/** A ferramenta que ENCERRA o agente: o modelo a chama para entregar a decisão final. */
export interface FinishTool<S extends z.ZodType = z.ZodType> extends ToolDefinition {
  readonly parameters: S;
}

/** Um passo do agente, para log, testes e (Fase 8) observabilidade. */
export interface AgentStep {
  readonly tool: string;
  readonly arguments: unknown;
  readonly result: string;
}

export type AgentOutcome<S extends z.ZodType> =
  /** Chamou a ferramenta final com argumentos válidos. */
  | {
      readonly kind: 'finished';
      readonly decision: z.infer<S>;
      readonly steps: readonly AgentStep[];
    }
  /** Respondeu em texto sem chamar a ferramenta final (comum em modelos pequenos). */
  | { readonly kind: 'answered'; readonly content: string; readonly steps: readonly AgentStep[] }
  /** Bateu no teto de passos sem decidir. */
  | { readonly kind: 'exhausted'; readonly steps: readonly AgentStep[] };

export interface RunAgentRequest<S extends z.ZodType> {
  readonly llm: LlmClient;
  readonly messages: readonly LlmMessage[];
  readonly tools: readonly AgentTool[];
  readonly finish: FinishTool<S>;
  /** TETO DE PASSOS: sem ele, um modelo pequeno pode chamar ferramentas para sempre. */
  readonly maxSteps: number;
  readonly temperature: number;
  readonly maxTokens?: number;
  readonly signal?: CancelSignal;
}

/**
 * O LOOP DE AGENTE (ReAct): pensar → agir (ferramenta) → observar → ... → decidir.
 *
 * A cada volta, o modelo vê a conversa e as ferramentas e pode:
 *   - pedir ferramentas: executamos e devolvemos o resultado como mensagem `tool`;
 *   - chamar a ferramenta final (`finish`): acabou, com a decisão validada;
 *   - responder em texto: acabou, sem decisão (quem chamou escolhe o que fazer).
 *
 * Três proteções, porque o modelo é entrada NÃO confiável:
 *   1. teto de passos;
 *   2. argumentos validados com zod (inválido = o modelo recebe o erro e pode corrigir);
 *   3. ferramenta repetida com os mesmos argumentos não roda de novo (evita loop).
 */
export async function runAgent<S extends z.ZodType>(
  request: RunAgentRequest<S>,
): Promise<AgentOutcome<S>> {
  const { llm, tools, finish, maxSteps } = request;
  const messages: LlmMessage[] = [...request.messages];
  const steps: AgentStep[] = [];
  const done = new Set<string>();

  for (let turn = 0; turn < maxSteps; turn++) {
    const reply = await llm.chatWithTools({
      messages,
      tools: [...tools, finish],
      temperature: request.temperature,
      maxTokens: request.maxTokens,
      signal: request.signal,
      trace: { step: 'agent-plan' },
    });
    if (reply.toolCalls.length === 0) {
      return { kind: 'answered', content: reply.content, steps };
    }
    messages.push({ role: 'assistant', content: reply.content, toolCalls: reply.toolCalls });

    for (const call of reply.toolCalls) {
      if (call.name === finish.name) {
        const decision = finish.parameters.safeParse(call.arguments);
        if (decision.success) return { kind: 'finished', decision: decision.data, steps };
        messages.push(observe(call, invalid(decision.error), steps));
        continue;
      }
      messages.push(observe(call, await execute(call, tools, done), steps));
    }
  }
  return { kind: 'exhausted', steps };
}

async function execute(
  call: ToolCall,
  tools: readonly AgentTool[],
  done: Set<string>,
): Promise<string> {
  const tool = tools.find((t) => t.name === call.name);
  if (!tool) {
    return `ERRO: a ferramenta "${call.name}" não existe. Use só: ${tools.map((t) => t.name).join(', ')}.`;
  }
  const args = tool.parameters.safeParse(call.arguments);
  if (!args.success) return invalid(args.error);

  const key = `${call.name} ${JSON.stringify(args.data)}`;
  if (done.has(key))
    return 'Você já fez exatamente isso. Use o resultado anterior e siga em frente.';
  done.add(key);
  return tool.execute(args.data);
}

const invalid = (error: z.ZodError) => `ERRO: argumentos inválidos. ${z.prettifyError(error)}`;

function observe(call: ToolCall, result: string, steps: AgentStep[]): LlmMessage {
  steps.push({ tool: call.name, arguments: call.arguments, result });
  return { role: 'tool', toolName: call.name, content: result };
}
