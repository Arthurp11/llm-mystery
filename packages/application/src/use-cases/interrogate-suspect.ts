import type { InvestigationId, Result, SuspectId } from '@mystery/domain';
import { ok } from '@mystery/domain';
import type { ApplicationError } from '../errors.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import type { SuspectDialogue } from '../ports/suspect-dialogue.js';
import { toClueView, type ClueView } from '../views.js';
import { loadInvestigation } from './load-investigation.js';

export interface InterrogateSuspectOutput {
  readonly answer: string;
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
  }): Promise<Result<InterrogateSuspectOutput, ApplicationError>> {
    const loaded = await loadInvestigation(this.deps, input.investigationId);
    if (!loaded.ok) return loaded;
    const { investigation, mysteryCase } = loaded.value;

    // 1. Valida ANTES de chamar a IA (lenta e cara).
    const allowed = investigation.checkCanInterrogate(mysteryCase, input.suspectId, input.question);
    if (!allowed.ok) return allowed;
    const suspect = allowed.value;

    // 2. Pede a resposta ao port. Hoje é um fake; na Fase 3, um LLM.
    const reply = await this.deps.dialogue.respond({
      caseId: mysteryCase.id,
      suspect,
      question: input.question.trim(),
      history: investigation.historyWith(suspect.id),
      knownClues: mysteryCase.testimonyCluesOf(suspect.id),
    });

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
      newClue: recorded.value.newClue ? toClueView(recorded.value.newClue) : null,
      remainingQuestions: investigation.remainingQuestions,
    });
  }
}
