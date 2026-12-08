import type { CancelSignal } from '@mystery/application';
import type { z } from 'zod';

/** Um pedido do modelo para executar uma ferramenta. Quem executa é o NOSSO código. */
export interface ToolCall {
  readonly name: string;
  /** Vem do modelo: entrada NÃO confiável, validada antes de usar. */
  readonly arguments: unknown;
}

/**
 * Uma mensagem da conversa com o LLM, no formato que todos os provedores usam.
 * - `assistant` pode trazer pedidos de ferramenta (`toolCalls`);
 * - `tool` devolve ao modelo o resultado de uma ferramenta que ele pediu.
 */
export type LlmMessage =
  | { readonly role: 'system' | 'user'; readonly content: string }
  | {
      readonly role: 'assistant';
      readonly content: string;
      readonly toolCalls?: readonly ToolCall[];
    }
  | { readonly role: 'tool'; readonly toolName: string; readonly content: string };

/** O que o modelo PODE pedir: nome, para que serve e o formato dos argumentos. */
export interface ToolDefinition {
  readonly name: string;
  /** O modelo decide se usa a ferramenta lendo isto: escreva como um manual. */
  readonly description: string;
  readonly parameters: z.ZodType;
}

export interface ChatWithToolsRequest extends Observable {
  readonly messages: readonly LlmMessage[];
  readonly tools: readonly ToolDefinition[];
  readonly temperature: number;
  readonly maxTokens?: number;
  readonly signal?: CancelSignal;
}

/** Uma vez do modelo: texto, pedidos de ferramenta, ou os dois. */
export interface ChatTurn {
  readonly content: string;
  readonly toolCalls: readonly ToolCall[];
}

/**
 * Ajustes finos de COMO o próximo token é sorteado (além da temperatura).
 * Todos opcionais: sem eles, vale o padrão do provedor.
 */
export interface Sampling {
  /** Sorteia só entre os tokens que somam esta probabilidade (ex.: 0.8 = corta a "cauda" improvável). */
  readonly topP?: number;
  /** Sorteia só entre os K tokens mais prováveis. */
  readonly topK?: number;
  /** Penaliza tokens que JÁ apareceram no texto: combate a repetição. 0 = desligado. */
  readonly presencePenalty?: number;
}

/**
 * OBSERVABILIDADE: de que ETAPA é esta chamada (ex.: "reveal", "speech",
 * "judge") e qual versão de prompt a montou. Não muda a geração: só vai
 * para os traces, para saber depois para onde foram o tempo e os tokens.
 */
export interface TraceTag {
  readonly step: string;
  readonly promptVersion?: string;
}

/** O que uma chamada custou, como o provedor reporta. */
export interface LlmUsage {
  readonly promptTokens: number;
  readonly promptMs: number;
  readonly outputTokens: number;
  readonly outputMs: number;
  /** Tempo carregando o modelo na memória (só com o modelo "frio"). */
  readonly loadMs: number;
}

/** Campos comuns a todo pedido: etiqueta e uso (opcionais; quem não liga, ignora). */
interface Observable {
  readonly trace?: TraceTag;
  /** Chamado uma vez, no fim, com o custo DESTA chamada (se o provedor reportar). */
  readonly onUsage?: (usage: LlmUsage) => void;
}

export interface GenerateObjectRequest<S extends z.ZodType> extends Observable {
  readonly messages: readonly LlmMessage[];
  /** Formato OBRIGATÓRIO da resposta. O provedor restringe a geração a ele e valida na volta. */
  readonly schema: S;
  /** 0 = previsível; ~0.7 = com personalidade; acima de 1 = solto demais. */
  readonly temperature: number;
  readonly sampling?: Sampling;
  /**
   * Teto de tokens gerados. Proteção contra a geração "desembestar" (ex.: um
   * modelo pequeno em loop): sem teto, só o timeout para, e enquanto isso o
   * servidor local fica ocupado e os outros pedidos esperam na fila.
   */
  readonly maxTokens?: number;
  /**
   * STREAMING (opcional): recebe o JSON gerado ATÉ AGORA, ainda incompleto,
   * a cada token novo. Ex.: `{"fala":"Eu esta` → `{"fala":"Eu estava`.
   * O objeto final, validado, continua sendo o retorno de `generateObject`.
   */
  readonly onPartialJson?: (jsonSoFar: string) => void;
  /** Abortado = pare de gerar. O provedor rejeita com o `reason` do signal (não com LlmError). */
  readonly signal?: CancelSignal;
}

export interface PrefillRequest extends Observable {
  readonly messages: readonly LlmMessage[];
  readonly signal?: CancelSignal;
}

/**
 * PORT: "gere um objeto com este formato" ou "converse podendo pedir ferramentas".
 *
 * Este port fala a língua do LLM (mensagens, schema, ferramentas), ao contrário
 * do SuspectDialogue, que fala a língua do jogo. Quem implementa: Ollama hoje,
 * Claude ou outro provedor amanhã, sem mudar nada no pacote `ai`.
 */
export interface LlmClient {
  /** Rejeita com `LlmError` se o provedor falhar ou a resposta quebrar o schema. */
  generateObject<S extends z.ZodType>(request: GenerateObjectRequest<S>): Promise<z.infer<S>>;
  /**
   * TOOL CALLING: uma vez da conversa, em que o modelo pode pedir ferramentas.
   * Não executa nada: só devolve os pedidos. Quem executa e repete é o agente.
   */
  chatWithTools(request: ChatWithToolsRequest): Promise<ChatTurn>;
  /**
   * LER SEM RESPONDER (opcional): o provedor processa estas mensagens e guarda
   * o resultado no CACHE DE PREFIXO, sem gerar resposta. Um pedido seguinte que
   * comece com o mesmo texto pula essa leitura. Quem não tem cache não implementa.
   */
  prefill?(request: PrefillRequest): Promise<void>;
}

/** Falha ao falar com o LLM (fora do ar, timeout, resposta fora do formato). */
export class LlmError extends Error {
  override readonly name = 'LlmError';
}
