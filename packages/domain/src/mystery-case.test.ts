import { describe, expect, it } from 'vitest';
import { InvalidCaseError } from './mystery-case.js';
import { SuspectId } from './shared/identifiers.js';
import { buildCase, ids, sceneClue, suspect, testimonyClue } from './testing/fixtures.js';

describe('MysteryCase.create (invariantes)', () => {
  it('creates a valid case', () => {
    const mysteryCase = buildCase();
    expect(mysteryCase.isCulprit(ids.loki)).toBe(true);
    expect(mysteryCase.isCulprit(ids.hodr)).toBe(false);
    expect(mysteryCase.culprit.id).toBe(ids.loki);
  });

  it('rejects a culprit who is not a suspect', () => {
    expect(() => buildCase({ culpritId: SuspectId('odin') })).toThrow(InvalidCaseError);
  });

  it('rejects fewer than 2 suspects', () => {
    expect(() => buildCase({ suspects: [suspect(ids.loki)] })).toThrow(/2 suspeitos/);
  });

  it('rejects duplicated suspect ids', () => {
    expect(() => buildCase({ suspects: [suspect(ids.loki), suspect(ids.loki)] })).toThrow(
      /duplicados/,
    );
  });

  it('rejects a case without enough clues to be solved', () => {
    expect(() => buildCase({ clues: [sceneClue(ids.sceneClue)] })).toThrow(/pistas suficientes/);
  });

  it('rejects a testimony from an unknown suspect', () => {
    const clues = [sceneClue(ids.sceneClue), testimonyClue(ids.lokiTestimony, SuspectId('odin'))];
    expect(() => buildCase({ clues })).toThrow(/suspeito inexistente/);
  });

  it('rejects a clue implicating an unknown suspect', () => {
    const clues = [sceneClue(ids.sceneClue), sceneClue(ids.otherSceneClue, [SuspectId('odin')])];
    expect(() => buildCase({ clues })).toThrow(/suspeito inexistente "odin"/);
  });

  it('lists the testimony clues of a suspect', () => {
    expect(
      buildCase()
        .testimonyCluesOf(ids.loki)
        .map((c) => c.id),
    ).toEqual([ids.lokiTestimony]);
  });
});
