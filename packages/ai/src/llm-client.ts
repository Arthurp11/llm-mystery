import type { CancelSignal } from '@mystery/application';
import type { z } from 'zod';

/** Uma mensagem da conversa com o LLM, no formato que todos os provedores usam. */
export interface LlmMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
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

export interface GenerateObjectRequest<S extends z.ZodType> {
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

/**
 * PORT: "gere um objeto com este formato a partir desta conversa".
 *
 * Este port fala a língua do LLM (mensagens, schema, temperatura), ao contrário
 * do SuspectDialogue, que fala a língua do jogo. Quem implementa: Ollama hoje,
 * Claude ou outro provedor amanhã, sem mudar nada no pacote `ai`.
 */
export interface LlmClient {
  /** Rejeita com `LlmError` se o provedor falhar ou a resposta quebrar o schema. */
  generateObject<S extends z.ZodType>(request: GenerateObjectRequest<S>): Promise<z.infer<S>>;
}

/** Falha ao falar com o LLM (fora do ar, timeout, resposta fora do formato). */
export class LlmError extends Error {
  override readonly name = 'LlmError';
}
