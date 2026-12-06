import type { SuspectPrompt } from './suspect-prompt.js';
import { suspectPromptV1 } from './suspect-v1.js';
import { suspectPromptV2 } from './suspect-v2.js';
import { suspectPromptV3 } from './suspect-v3.js';

export type { SuspectPrompt } from './suspect-prompt.js';
export { suspectPromptV1, suspectPromptV2, suspectPromptV3 };

/** Todas as versões publicadas, por nome (para escolher via configuração ou comparar). */
export const SUSPECT_PROMPTS: Readonly<Record<string, SuspectPrompt>> = {
  [suspectPromptV1.version]: suspectPromptV1,
  [suspectPromptV2.version]: suspectPromptV2,
  [suspectPromptV3.version]: suspectPromptV3,
};

/** A versão em uso no jogo. */
export const DEFAULT_SUSPECT_PROMPT = suspectPromptV3;
