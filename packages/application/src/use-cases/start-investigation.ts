import {
  err,
  Investigation,
  INVESTIGATION_RULES,
  InvestigationId,
  ok,
  type CaseId,
  type Result,
} from '@mystery/domain';
import type { ApplicationError } from '../errors.js';
import type { IdGenerator } from '../ports/id-generator.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import { toSceneClueViews, toSuspectView, type SuspectView } from '../views.js';

export interface StartInvestigationOutput {
  readonly investigationId: string;
  readonly themeId: string;
  readonly caseTitle: string;
  readonly victim: string;
  readonly summary: string;
  readonly suspects: readonly SuspectView[];
  /** Objetos do cenário que podem ser examinados (sem revelar o conteúdo). */
  readonly examinables: readonly { id: string; location: string }[];
  readonly maxQuestions: number;
  readonly minCluesToAccuse: number;
}

/**
 * CASO DE USO: começar uma partida.
 *
 * Recebe as dependências pelo construtor (injeção de dependência) e só
 * conhece as INTERFACES. Quem decide se é memória ou Postgres é a API.
 */
export class StartInvestigation {
  constructor(
    private readonly deps: {
      cases: MysteryCaseRepository;
      investigations: InvestigationRepository;
      ids: IdGenerator;
    },
  ) {}

  async execute(input: {
    caseId: CaseId;
  }): Promise<Result<StartInvestigationOutput, ApplicationError>> {
    const mysteryCase = await this.deps.cases.findById(input.caseId);
    if (!mysteryCase) return err('CASE_NOT_FOUND');

    const investigation = Investigation.start(InvestigationId(this.deps.ids.next()), mysteryCase);
    const saved = await this.deps.investigations.save(investigation);
    if (!saved.ok) return saved;

    return ok({
      investigationId: investigation.id,
      themeId: mysteryCase.themeId,
      caseTitle: mysteryCase.title,
      victim: mysteryCase.victim,
      summary: mysteryCase.summary,
      suspects: mysteryCase.suspects.map(toSuspectView),
      examinables: toSceneClueViews(mysteryCase),
      maxQuestions: INVESTIGATION_RULES.maxInterrogations,
      minCluesToAccuse: INVESTIGATION_RULES.minCluesToAccuse,
    });
  }
}
