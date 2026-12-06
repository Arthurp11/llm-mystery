import {
  ok,
  type InvestigationId,
  type InvestigationStatus,
  type Result,
  type SuspectId,
} from '@mystery/domain';
import type { ApplicationError } from '../errors.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import { toSuspectView, type SuspectView } from '../views.js';
import { loadInvestigation } from './load-investigation.js';

export interface MakeAccusationOutput {
  readonly correct: boolean;
  readonly status: InvestigationStatus;
  /** Com a partida encerrada, a verdade pode ser revelada. */
  readonly culprit: SuspectView;
}

/**
 * CASO DE USO: acusar alguém. Encerra a partida (acertando ou errando).
 * Na Fase 7, o LLM-as-a-judge vai avaliar também o `reasoning`.
 */
export class MakeAccusation {
  constructor(
    private readonly deps: {
      cases: MysteryCaseRepository;
      investigations: InvestigationRepository;
    },
  ) {}

  async execute(input: {
    investigationId: InvestigationId;
    suspectId: SuspectId;
    reasoning: string;
  }): Promise<Result<MakeAccusationOutput, ApplicationError>> {
    const loaded = await loadInvestigation(this.deps, input.investigationId);
    if (!loaded.ok) return loaded;
    const { investigation, mysteryCase } = loaded.value;

    const accused = investigation.accuse(mysteryCase, {
      suspectId: input.suspectId,
      reasoning: input.reasoning,
    });
    if (!accused.ok) return accused;

    const saved = await this.deps.investigations.save(investigation);
    if (!saved.ok) return saved;

    return ok({
      correct: accused.value.correct,
      status: investigation.currentStatus,
      culprit: toSuspectView(mysteryCase.culprit),
    });
  }
}
