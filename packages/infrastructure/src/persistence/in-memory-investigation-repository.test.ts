import { describe, expect, it } from 'vitest';
import { Investigation, InvestigationId } from '@mystery/domain';
import { buildCase, ids } from '@mystery/domain/testing';
import { InMemoryInvestigationRepository } from './in-memory-investigation-repository.js';

describe('InMemoryInvestigationRepository', () => {
  const mysteryCase = buildCase();

  async function savedInvestigation() {
    const repo = new InMemoryInvestigationRepository();
    const inv = Investigation.start(InvestigationId('inv-1'), mysteryCase);
    expect(await repo.save(inv)).toEqual({ ok: true, value: undefined });
    return { repo, id: inv.id };
  }

  it('returns null for unknown ids', async () => {
    expect(await new InMemoryInvestigationRepository().findById(InvestigationId('x'))).toBeNull();
  });

  it('behaves like a database: changes only persist after save()', async () => {
    const { repo, id } = await savedInvestigation();

    const loaded = (await repo.findById(id))!;
    loaded.examineClue(mysteryCase, ids.sceneClue); // mudou, mas não salvou
    expect((await repo.findById(id))?.discoveredClues).toEqual([]);

    await repo.save(loaded);
    expect((await repo.findById(id))?.discoveredClues).toEqual([ids.sceneClue]);
  });

  it('increments the version on every save', async () => {
    const { repo, id } = await savedInvestigation();
    expect((await repo.findById(id))?.version).toBe(1);

    await repo.save((await repo.findById(id))!);
    expect((await repo.findById(id))?.version).toBe(2);
  });

  it('rejects a stale save (optimistic locking): two requests loaded the same version', async () => {
    const { repo, id } = await savedInvestigation();

    // Duas requisições simultâneas carregam a MESMA versão...
    const requestA = (await repo.findById(id))!;
    const requestB = (await repo.findById(id))!;

    requestA.examineClue(mysteryCase, ids.sceneClue);
    requestB.examineClue(mysteryCase, ids.otherSceneClue);

    // ...a primeira a salvar vence; a segunda recebe CONFLICT e não sobrescreve.
    expect(await repo.save(requestA)).toEqual({ ok: true, value: undefined });
    expect(await repo.save(requestB)).toEqual({ ok: false, error: 'CONFLICT' });
    expect((await repo.findById(id))?.discoveredClues).toEqual([ids.sceneClue]);
  });
});
