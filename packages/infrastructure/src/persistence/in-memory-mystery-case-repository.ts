import type { MysteryCaseRepository } from '@mystery/application';
import type { CaseId, MysteryCase } from '@mystery/domain';

/** ADAPTER: casos fixos, carregados do código (conteúdo do autor). */
export class InMemoryMysteryCaseRepository implements MysteryCaseRepository {
  private readonly cases: ReadonlyMap<string, MysteryCase>;

  constructor(cases: readonly MysteryCase[]) {
    this.cases = new Map(cases.map((c) => [c.id, c]));
  }

  async findById(id: CaseId): Promise<MysteryCase | null> {
    return this.cases.get(id) ?? null;
  }
}
