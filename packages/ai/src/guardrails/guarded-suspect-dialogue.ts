import type {
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOptions,
  SuspectDialogueOutput,
  SuspectWarmUpInput,
} from '@mystery/application';
import { LlmError } from '../llm-client.js';
import { checkAnswer, checkQuestion } from './guardrails.js';

/**
 * A fala do modelo não passou no guardrail de saída. É um LlmError de propósito:
 * para quem está em volta (o FallbackSuspectDialogue), uma resposta inaceitável
 * é uma falha do LLM como outra qualquer, e o roteiro fixo assume.
 */
export class GuardrailViolation extends LlmError {
  constructor(readonly rule: string) {
    super(`Guardrail de saída: ${rule}`);
  }
}

export interface GuardrailEvent {
  readonly stage: 'input' | 'output';
  readonly rule: string;
  readonly suspectId: string;
  readonly text: string;
}

/** Respostas no personagem para uma tentativa de injection: o jogo continua, a pergunta é gasta. */
const DEFLECTIONS = [
  (name: string) =>
    `*${name} estreita os olhos* Palavras estranhas, völva. Isso é feitiço? Pergunte direito.`,
  (name: string) => `*${name} cruza os braços* Não sei que runa é essa. Pergunte sobre o crime.`,
  (name: string) =>
    `*${name} ri, sem achar graça* Truques de palavras não me dobram. O que você quer saber?`,
];

/**
 * DECORATOR com guardrails em volta de qualquer SuspectDialogue:
 *
 * - ENTRADA: pergunta com cara de prompt injection nem chega ao modelo. O
 *   suspeito desconversa no personagem (sem pista) e o evento é registrado.
 * - SAÍDA: fala fora do personagem, ou copiando o segredo, vira GuardrailViolation.
 *
 * Montagem: Fallback(Guarded(Chained), roteiro). Assim uma violação de saída
 * cai no roteiro, e o jogador recebe uma fala segura.
 */
export class GuardedSuspectDialogue implements SuspectDialogue {
  constructor(
    private readonly inner: SuspectDialogue,
    private readonly onEvent: (event: GuardrailEvent) => void = () => {},
  ) {}

  async respond(
    input: SuspectDialogueInput,
    options?: SuspectDialogueOptions,
  ): Promise<SuspectDialogueOutput> {
    const suspectId = String(input.suspect.id);
    const asked = checkQuestion(input.question);
    if (asked.flagged) {
      this.onEvent({ stage: 'input', rule: asked.rule!, suspectId, text: input.question });
      const pick = DEFLECTIONS[input.history.length % DEFLECTIONS.length]!;
      return { answer: pick(input.suspect.name), revealedClueId: null, emotion: 'desconfiança' };
    }

    const output = await this.inner.respond(input, options);
    const said = checkAnswer(
      output.answer,
      input.suspect.secret,
      input.knownClues.map((c) => `${c.title} ${c.description}`),
    );
    if (!said.ok) {
      this.onEvent({ stage: 'output', rule: said.rule!, suspectId, text: output.answer });
      throw new GuardrailViolation(said.rule!);
    }
    return output;
  }

  async warmUp(input: SuspectWarmUpInput): Promise<void> {
    await this.inner.warmUp?.(input);
  }
}
