import type { InvestigationId, Result, SuspectId } from '@mystery/domain';
import { ok } from '@mystery/domain';
import type { ApplicationError } from '../errors.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import type { CancelSignal } from '../ports/cancel-signal.js';
import type { SuspectDialogue } from '../ports/suspect-dialogue.js';
import { toClueView, type ClueView } from '../views.js';
import { loadInvestigation } from './load-investigation.js';

export interface InterrogateSuspectOutput {
  readonly answer: string;
  readonly emotion: string | null;
  readonly newClue: ClueView | null;
  readonly remainingQuestions: number;
}

/**
 * CASO DE USO: interrogar um suspeito.
 *
 * Repare que ele só ORQUESTRA: carregar → validar → pedir a resposta → registrar → salvar.
 * Nenhuma regra de negócio mora aqui; todas estão na Investigation.
 */
export class InterrogateSuspect {
  constructor(
    private readonly deps: {
      cases: MysteryCaseRepository;
      investigations: InvestigationRepository;
      dialogue: SuspectDialogue;
    },
  ) {}

  async execute(input: {
    investigationId: InvestigationId;
    suspectId: SuspectId;
    question: string;
    /** Recebe a fala aos pedaços, enquanto o suspeito "fala" (streaming). */
    onAnswerDelta?: (delta: string) => void;
    /** Abortado quando ninguém espera mais a resposta (ex.: o jogador fechou a conexão). */
    signal?: CancelSignal;
  }): Promise<Result<InterrogateSuspectOutput, ApplicationError>> {
    const loaded = await loadInvestigation(this.deps, input.investigationId);
    if (!loaded.ok) return loaded;
    const { investigation, mysteryCase } = loaded.value;

    // 1. Valida ANTES de chamar a IA (lenta e cara).
    const allowed = investigation.checkCanInterrogate(mysteryCase, input.suspectId, input.question);
    if (!allowed.ok) return allowed;
    const suspect = allowed.value;

    // 2. Pede a resposta ao port (um LLM ou o roteiro fixo: a aplicação não sabe qual).
    const reply = await this.deps.dialogue.respond(
      {
        caseId: mysteryCase.id,
        briefing: {
          title: mysteryCase.title,
          victim: mysteryCase.victim,
          summary: mysteryCase.summary,
        },
        suspect,
        question: input.question.trim(),
        history: investigation.historyWith(suspect.id),
        knownClues: mysteryCase.testimonyCluesOf(suspect.id),
      },
      { onAnswerDelta: input.onAnswerDelta, signal: input.signal },
    );

    // Se o jogador saiu enquanto o suspeito falava, NÃO gasta a pergunta:
    // ele nunca viu a resposta, e o jogo dele ainda conta com essa pergunta.
    input.signal?.throwIfAborted();

    // 3. O domínio registra e decide se a pista revelada vale.
    const recorded = investigation.interrogate(mysteryCase, {
      suspectId: suspect.id,
      question: input.question,
      answer: reply.answer,
      revealedClueId: reply.revealedClueId,
    });
    if (!recorded.ok) return recorded;

    const saved = await this.deps.investigations.save(investigation);
    if (!saved.ok) return saved;

    return ok({
      answer: reply.answer,
      emotion: reply.emotion ?? null,
      newClue: recorded.value.newClue ? toClueView(recorded.value.newClue) : null,
      remainingQuestions: investigation.remainingQuestions,
    });
  }
}
