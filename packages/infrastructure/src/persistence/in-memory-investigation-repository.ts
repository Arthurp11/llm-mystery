import type { InvestigationRepository } from '@mystery/application';
import { Investigation, type InvestigationId, type InvestigationSnapshot } from '@mystery/domain';

/**
 * ADAPTER do port InvestigationRepository, guardando em memória.
 * Some quando o servidor reinicia — suficiente até a Fase 4 (Postgres).
 *
 * Guarda snapshots (cópias), não o objeto, para se comportar como um banco:
 * mudar a Investigation sem chamar save() não altera o que está salvo.
 */
export class InMemoryInvestigationRepository implements InvestigationRepository {
  private readonly store = new Map<string, InvestigationSnapshot>();

  async findById(id: InvestigationId): Promise<Investigation | null> {
    const snapshot = this.store.get(id);
    return snapshot ? Investigation.restore(snapshot) : null;
  }

  async save(investigation: Investigation): Promise<void> {
    this.store.set(investigation.id, investigation.toSnapshot());
  }
}
