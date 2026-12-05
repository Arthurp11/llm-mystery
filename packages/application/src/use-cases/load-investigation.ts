import {
  err,
  ok,
  type Investigation,
  type InvestigationId,
  type MysteryCase,
  type Result,
} from '@mystery/domain';
import type { ApplicationError } from '../errors.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';

/** Passo comum a quase todos os casos de uso: carregar a partida e o seu caso. */
export async function loadInvestigation(
  deps: { investigations: InvestigationRepository; cases: MysteryCaseRepository },
  id: InvestigationId,
): Promise<Result<{ investigation: Investigation; mysteryCase: MysteryCase }, ApplicationError>> {
  const investigation = await deps.investigations.findById(id);
  if (!investigation) return err('INVESTIGATION_NOT_FOUND');

  const mysteryCase = await deps.cases.findById(investigation.caseId);
  if (!mysteryCase) return err('CASE_NOT_FOUND');

  return ok({ investigation, mysteryCase });
}
