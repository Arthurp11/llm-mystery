import type { CaseId, Investigation, InvestigationId, MysteryCase } from '@mystery/domain';

/**
 * PORTS de persistência. A aplicação diz DO QUE precisa;
 * a infraestrutura decide COMO (memória agora, Postgres na Fase 4).
 *
 * Interfaces pequenas e separadas (o "I" do SOLID): casos são só leitura
 * (conteúdo do autor), investigações são lidas e salvas.
 */
export interface MysteryCaseRepository {
  findById(id: CaseId): Promise<MysteryCase | null>;
}

export interface InvestigationRepository {
  findById(id: InvestigationId): Promise<Investigation | null>;
  save(investigation: Investigation): Promise<void>;
}
