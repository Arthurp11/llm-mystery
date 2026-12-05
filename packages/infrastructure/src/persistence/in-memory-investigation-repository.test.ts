import { describe, expect, it } from 'vitest';
import { Investigation, InvestigationId } from '@mystery/domain';
import { buildCase, ids } from '@mystery/domain/testing';
import { InMemoryInvestigationRepository } from './in-memory-investigation-repository.js';

describe('InMemoryInvestigationRepository', () => {
  const mysteryCase = buildCase();

  it('returns null for unknown ids', async () => {
    expect(await new InMemoryInvestigationRepository().findById(InvestigationId('x'))).toBeNull();
  });

  it('behaves like a database: changes only persist after save()', async () => {
    const repo = new InMemoryInvestigationRepository();
    const inv = Investigation.start(InvestigationId('inv-1'), mysteryCase);
    await repo.save(inv);

    inv.examineClue(mysteryCase, ids.sceneClue); // mudou, mas não salvou
    expect((await repo.findById(inv.id))?.discoveredClues).toEqual([]);

    await repo.save(inv);
    expect((await repo.findById(inv.id))?.discoveredClues).toEqual([ids.sceneClue]);
  });
});
