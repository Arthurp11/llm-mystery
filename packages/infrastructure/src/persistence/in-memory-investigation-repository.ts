import type { InvestigationRepository, SaveConflict } from '@mystery/application';
import {
  err,
  Investigation,
  ok,
  type InvestigationId,
  type InvestigationSnapshot,
  type Result,
} from '@mystery/domain';

/**
 * ADAPTER do port InvestigationRepository, guardando em memória.
 * Some quando o servidor reinicia — suficiente até a Fase 4 (Postgres).
 *
 * Guarda snapshots (cópias), não o objeto, para se comportar como um banco:
 * mudar a Investigation sem chamar save() não altera o que está salvo.
 *
 * OPTIMISTIC LOCKING: só salva se a versão guardada ainda for a que foi
 * carregada. Se outra requisição salvou antes, devolve CONFLICT.
 */
export class InMemoryInvestigationRepository implements InvestigationRepository {
  private readonly store = new Map<string, InvestigationSnapshot>();

  async findById(id: InvestigationId): Promise<Investigation | null> {
    const snapshot = this.store.get(id);
    return snapshot ? Investigation.restore(snapshot) : null;
  }

  async save(investigation: Investigation): Promise<Result<void, SaveConflict>> {
    // Partida nova: nada guardado ainda = versão 0.
    const storedVersion = this.store.get(investigation.id)?.version ?? 0;
    if (storedVersion !== investigation.version) return err('CONFLICT');

    this.store.set(investigation.id, {
      ...investigation.toSnapshot(),
      version: investigation.version + 1,
    });
    return ok(undefined);
  }
}
