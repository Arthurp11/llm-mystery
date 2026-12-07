import type { CaseId, Investigation, InvestigationId, MysteryCase, Result } from '@mystery/domain';

/**
 * PORTS de persistência. A aplicação diz DO QUE precisa;
 * a infraestrutura decide COMO (memória agora, Postgres na Fase 4).
 *
 * Interfaces pequenas e separadas (o "I" do SOLID): casos são só leitura
 * (conteúdo do autor), investigações são lidas e salvas.
 */
export interface MysteryCaseRepository {
  findById(id: CaseId): Promise<MysteryCase | null>;
  /** Ids de todos os casos jogáveis, sempre na mesma ordem (o sorteio depende disso). */
  listIds(): Promise<readonly CaseId[]>;
}

/** Outra requisição salvou a mesma partida antes desta (optimistic locking). */
export type SaveConflict = 'CONFLICT';

export interface InvestigationRepository {
  findById(id: InvestigationId): Promise<Investigation | null>;
  /**
   * Salva somente se a versão guardada ainda for `investigation.version`.
   * Caso contrário, NÃO sobrescreve e devolve CONFLICT.
   * Depois de salvar, a instância fica desatualizada: recarregue para salvar de novo.
   */
  save(investigation: Investigation): Promise<Result<void, SaveConflict>>;
}
