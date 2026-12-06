import type { RevealPrompt } from './reveal-prompt.js';
import { revealPromptV1 } from './reveal-v1.js';
import { revealPromptV2 } from './reveal-v2.js';

export type { RevealPrompt } from './reveal-prompt.js';
export { revealPromptV1, revealPromptV2 };
export * from './speech-v1.js';

/** Versões publicadas do classificador, por nome. */
export const REVEAL_PROMPTS: Readonly<Record<string, RevealPrompt>> = {
  [revealPromptV1.version]: revealPromptV1,
  [revealPromptV2.version]: revealPromptV2,
};

/** O classificador em uso no jogo. */
export const DEFAULT_REVEAL_PROMPT: RevealPrompt = revealPromptV2;
