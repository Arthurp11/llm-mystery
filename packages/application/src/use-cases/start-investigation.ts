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
import type { RandomSource } from '../ports/random-source.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import { toSceneClueViews, toSuspectView, type SuspectView } from '../views.js';

export interface StartInvestigationInput {
  /** Caso pedido. Sem ele, a partida sorteia um entre os disponíveis. */
  readonly caseId?: CaseId;
  /** No sorteio, evita este caso (o último jogado), se houver outra opção. */
  readonly avoidCaseId?: CaseId;
}

export interface StartInvestigationOutput {
  readonly investigationId: string;
  readonly caseId: string;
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
 * CASO DE USO: começar uma partida, num caso pedido ou sorteado.
 *
 * Recebe as dependências pelo construtor (injeção de dependência) e só
 * conhece as INTERFACES. Quem decide se é memória ou Postgres é a API,
 * e quem decide se o sorteio é de verdade ou previsível (testes) também.
 */
export class StartInvestigation {
  constructor(
    private readonly deps: {
      cases: MysteryCaseRepository;
      investigations: InvestigationRepository;
      ids: IdGenerator;
      random: RandomSource;
    },
  ) {}

  async execute(
    input: StartInvestigationInput = {},
  ): Promise<Result<StartInvestigationOutput, ApplicationError>> {
    const caseId = input.caseId ?? (await this.drawCase(input.avoidCaseId));
    const mysteryCase = caseId ? await this.deps.cases.findById(caseId) : null;
    if (!mysteryCase) return err('CASE_NOT_FOUND');

    const investigation = Investigation.start(InvestigationId(this.deps.ids.next()), mysteryCase);
    const saved = await this.deps.investigations.save(investigation);
    if (!saved.ok) return saved;

    return ok({
      investigationId: investigation.id,
      caseId: mysteryCase.id,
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

  /**
   * Sorteia um caso. Evita repetir o anterior quando há outro para jogar:
   * com 3 casos, quem joga de novo sempre vê uma história diferente.
   */
  private async drawCase(avoid: CaseId | undefined): Promise<CaseId | undefined> {
    const all = await this.deps.cases.listIds();
    const pool = all.length > 1 ? all.filter((id) => id !== avoid) : all;
    // min(): protege contra um next() que devolva 1 (fora do contrato, mas barato de evitar).
    const index = Math.min(Math.floor(this.deps.random.next() * pool.length), pool.length - 1);
    return pool[index];
  }
}
