import type { z } from 'zod';
import type { AccusationJudgeInput, RubricScore } from '@mystery/application';
import type { LlmMessage } from '../../llm-client.js';

/** As notas lidas da resposta do modelo, ANTES das regras fixas do juiz (soma, pessoa errada). */
export interface RawJudgement {
  readonly evidence: RubricScore;
  readonly motiveAndMeans: RubricScore;
  readonly logic: RubricScore;
  readonly feedback: string;
}

/**
 * Uma VERSÃO do juiz da acusação: prompt, schema e como ler o resultado.
 * Medimos as versões com o dataset rotulado (pnpm eval:judge, JUDGE_PROMPT=...).
 */
export interface AccusationJudgePrompt<S extends z.ZodType = z.ZodType> {
  readonly version: string;
  buildMessages(input: AccusationJudgeInput): LlmMessage[];
  /** O schema pode depender da entrada (ex.: só ids de pistas do caderno). */
  schema(input: AccusationJudgeInput): S;
  interpret(result: z.infer<S>, input: AccusationJudgeInput): RawJudgement;
}
