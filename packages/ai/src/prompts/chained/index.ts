import type { RevealPrompt } from './reveal-prompt.js';
import { revealPromptV1 } from './reveal-v1.js';
import { revealPromptV2 } from './reveal-v2.js';

import type { SpeechPrompt } from './speech-prompt.js';
import { speechPromptV1 } from './speech-v1.js';
import { speechPromptV2 } from './speech-v2.js';
import { speechPromptV3 } from './speech-v3.js';
import { speechPromptV4 } from './speech-v4.js';

export type { RevealPrompt } from './reveal-prompt.js';
export type { SpeechPrompt } from './speech-prompt.js';
export { revealPromptV1, revealPromptV2, speechPromptV2, speechPromptV3, speechPromptV4 };
export * from './speech-v1.js';

/** Versões publicadas do classificador, por nome. */
export const REVEAL_PROMPTS: Readonly<Record<string, RevealPrompt>> = {
  [revealPromptV1.version]: revealPromptV1,
  [revealPromptV2.version]: revealPromptV2,
};

/** O classificador em uso no jogo. */
export const DEFAULT_REVEAL_PROMPT: RevealPrompt = revealPromptV2;

/** Versões publicadas do prompt de fala, por nome. */
export const SPEECH_PROMPTS: Readonly<Record<string, SpeechPrompt>> = {
  [speechPromptV1.version]: speechPromptV1,
  [speechPromptV2.version]: speechPromptV2,
  [speechPromptV3.version]: speechPromptV3,
  [speechPromptV4.version]: speechPromptV4,
};

/** A fala em uso no jogo (v4 = v3 reordenada: o fixo primeiro, para o cache de prefixo). */
export const DEFAULT_SPEECH_PROMPT: SpeechPrompt = speechPromptV4;
