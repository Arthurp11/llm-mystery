import { ok, type ClueId, type InvestigationId, type Result } from '@mystery/domain';
import type { ApplicationError } from '../errors.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import { toClueView, type ClueView } from '../views.js';
import { loadInvestigation } from './load-investigation.js';

export interface ExamineClueOutput {
  readonly clue: ClueView;
  readonly isNew: boolean;
}

/** CASO DE USO: examinar um objeto do cenário. */
export class ExamineClue {
  constructor(
    private readonly deps: {
      cases: MysteryCaseRepository;
      investigations: InvestigationRepository;
    },
  ) {}

  async execute(input: {
    investigationId: InvestigationId;
    clueId: ClueId;
  }): Promise<Result<ExamineClueOutput, ApplicationError>> {
    const loaded = await loadInvestigation(this.deps, input.investigationId);
    if (!loaded.ok) return loaded;
    const { investigation, mysteryCase } = loaded.value;

    const examined = investigation.examineClue(mysteryCase, input.clueId);
    if (!examined.ok) return examined;

    if (examined.value.isNew) {
      const saved = await this.deps.investigations.save(investigation);
      if (!saved.ok) return saved;
    }

    return ok({ clue: toClueView(examined.value.clue), isNew: examined.value.isNew });
  }
}
