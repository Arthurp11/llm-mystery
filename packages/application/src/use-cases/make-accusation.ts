import {
  ok,
  type InvestigationId,
  type InvestigationStatus,
  type Result,
  type SuspectId,
} from '@mystery/domain';
import type { ApplicationError } from '../errors.js';
import type { AccusationJudge, AccusationVerdict } from '../ports/accusation-judge.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import { toSuspectView, type SuspectView } from '../views.js';
import { loadInvestigation } from './load-investigation.js';

export interface MakeAccusationOutput {
  readonly correct: boolean;
  readonly status: InvestigationStatus;
  /** Com a partida encerrada, a verdade pode ser revelada. */
  readonly culprit: SuspectView;
  /** A nota do juiz para o raciocínio; null sem juiz ou se ele falhar. */
  readonly evaluation: AccusationVerdict | null;
}

/**
 * CASO DE USO: acusar alguém. Encerra a partida (acertando ou errando).
 * Com um juiz (Fase 7), o `reasoning` também ganha uma nota. O juiz vem DEPOIS
 * de salvar: a partida está decidida, e um juiz fora do ar não muda o resultado.
 */
export class MakeAccusation {
  constructor(
    private readonly deps: {
      cases: MysteryCaseRepository;
      investigations: InvestigationRepository;
      judge?: AccusationJudge;
      /** Avisado quando o juiz falha (a acusação segue valendo, sem nota). */
      onJudgeError?: (error: unknown) => void;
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

    const discovered = new Set(investigation.discoveredClues);
    const evaluation = await this.evaluate({
      briefing: mysteryCase,
      culprit: mysteryCase.culprit,
      // O domínio já validou o suspeito acusado: aqui ele existe.
      accused: mysteryCase.suspects.find((s) => s.id === input.suspectId) ?? mysteryCase.culprit,
      reasoning: input.reasoning,
      discoveredClues: mysteryCase.clues.filter((c) => discovered.has(c.id)),
    });

    return ok({
      correct: accused.value.correct,
      status: investigation.currentStatus,
      culprit: toSuspectView(mysteryCase.culprit),
      evaluation,
    });
  }

  private async evaluate(
    input: Parameters<AccusationJudge['judge']>[0],
  ): Promise<AccusationVerdict | null> {
    if (!this.deps.judge) return null;
    try {
      return await this.deps.judge.judge(input);
    } catch (error) {
      this.deps.onJudgeError?.(error);
      return null;
    }
  }
}
