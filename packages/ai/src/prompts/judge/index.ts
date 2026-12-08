import { accusationJudgeV1 } from './accusation-v1.js';
import { accusationJudgeV2 } from './accusation-v2.js';
import type { AccusationJudgePrompt } from './judge-prompt.js';

export type { AccusationJudgePrompt, RawJudgement } from './judge-prompt.js';
export { accusationJudgeV1, accusationJudgeV2 };

/** Todas as versões do juiz, por nome (para comparar no eval: JUDGE_PROMPT=...). */
export const ACCUSATION_JUDGE_PROMPTS: Readonly<Record<string, AccusationJudgePrompt>> = {
  [accusationJudgeV1.version]: accusationJudgeV1,
  [accusationJudgeV2.version]: accusationJudgeV2,
};

/** A versão em uso no jogo. */
export const DEFAULT_ACCUSATION_JUDGE: AccusationJudgePrompt = accusationJudgeV2;
