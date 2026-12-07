import type { z } from 'zod';
import type { SuspectDialogueInput, SuspectWarmUpInput } from '@mystery/application';
import type { LlmMessage } from '../../llm-client.js';

/**
 * Uma VERSÃO do classificador de pistas (passo 1 da cadeia).
 * Cada versão define o prompt, o schema e como ler a decisão do resultado.
 * Medimos as versões com o dataset rotulado (pnpm --filter @mystery/api eval:reveal).
 */
export interface RevealPrompt<S extends z.ZodType = z.ZodType> {
  readonly version: string;
  buildMessages(input: SuspectDialogueInput): LlmMessage[];
  /** Só a parte FIXA do prompt (sem pergunta), para aquecer o cache de prefixo. */
  buildWarmUp?(input: SuspectWarmUpInput): LlmMessage[];
  schema(knownClueIds: readonly string[]): S;
  /** O id da pista escolhida, ou null. */
  pick(result: z.infer<S>): string | null;
}
