import type {
  AccusationJudge,
  AccusationJudgeInput,
  AccusationVerdict,
} from '@mystery/application';
import type { LlmClient } from '../llm-client.js';
import { DEFAULT_ACCUSATION_JUDGE } from '../prompts/judge/index.js';
import type { AccusationJudgePrompt } from '../prompts/judge/judge-prompt.js';

/** Justificativas curtas + feedback: o JSON inteiro cabe com folga. */
const JUDGE_MAX_TOKENS = 600;

/**
 * Adapter do port AccusationJudge usando um LLM.
 *
 * O que o código SABE, o código decide; o modelo só julga o que exige leitura:
 * - a soma é calculada aqui (o modelo erra conta);
 * - acusou a pessoa errada? Então não explicou o meio e o motivo DO CRIME:
 *   `meioEMotivo` vai a 0, diga o modelo o que disser.
 */
export class LlmAccusationJudge implements AccusationJudge {
  constructor(
    private readonly llm: LlmClient,
    private readonly prompt: AccusationJudgePrompt = DEFAULT_ACCUSATION_JUDGE,
  ) {}

  get version(): string {
    return this.prompt.version;
  }

  async judge(input: AccusationJudgeInput): Promise<AccusationVerdict> {
    const result = await this.llm.generateObject({
      messages: this.prompt.buildMessages(input),
      schema: this.prompt.schema(input),
      temperature: 0,
      maxTokens: JUDGE_MAX_TOKENS,
      trace: { step: 'judge', promptVersion: this.prompt.version },
    });
    const raw = this.prompt.interpret(result, input);

    const wrongPerson = input.accused.id !== input.culprit.id;
    const { evidence, logic } = raw;
    const motiveAndMeans = wrongPerson
      ? { score: 0 as const, why: 'Acusou a pessoa errada: o meio e o motivo não são os do crime.' }
      : raw.motiveAndMeans;

    return {
      evidence,
      motiveAndMeans,
      logic,
      total: evidence.score + motiveAndMeans.score + logic.score,
      feedback: raw.feedback.trim(),
    };
  }
}
