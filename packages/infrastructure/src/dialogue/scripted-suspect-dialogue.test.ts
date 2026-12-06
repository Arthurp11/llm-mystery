import { describe, expect, it } from 'vitest';
import { CaseId, ClueId, type Clue, type Interrogation } from '@mystery/domain';
import { ALL_CASES, ALL_SCRIPTS, deathOfBaldr, DEATH_OF_BALDR_ID } from '../content/index.js';
import { ScriptedSuspectDialogue } from './scripted-suspect-dialogue.js';

const dialogue = new ScriptedSuspectDialogue(ALL_SCRIPTS);
const hodr = deathOfBaldr.findSuspect(deathOfBaldr.suspects[1]!.id)!;
const briefing = {
  title: deathOfBaldr.title,
  victim: deathOfBaldr.victim,
  summary: deathOfBaldr.summary,
};

const ask = (question: string, history: Interrogation[] = [], knownClues?: readonly Clue[]) =>
  dialogue.respond({
    caseId: DEATH_OF_BALDR_ID,
    briefing,
    suspect: hodr,
    question,
    history,
    knownClues: knownClues ?? deathOfBaldr.testimonyCluesOf(hodr.id),
  });

describe('ScriptedSuspectDialogue', () => {
  it('reveals the testimony when the question touches the right subject (ignoring accents)', async () => {
    const reply = await ask('Foi você que LANÇOU o dardo?');
    expect(reply.revealedClueId).toBe(ClueId('guided-hand'));
  });

  it('answers in character without revealing anything for an unrelated question', async () => {
    const reply = await ask('Você gosta de hidromel?');
    expect(reply.revealedClueId).toBeNull();
    expect(reply.answer.length).toBeGreaterThan(0);
  });

  it('matches keywords only at the start of a word', async () => {
    // "mao" está DENTRO de "irmao": não deve revelar nada.
    expect((await ask('Você amava seu irmão?')).revealedClueId).toBeNull();
    // ...mas a palavra "mão" sozinha (ou começando a palavra) revela.
    expect((await ask('Quem guiou sua mão?')).revealedClueId).toBe(ClueId('guided-hand'));
  });

  it('rotates fallback lines deterministically based on the history', async () => {
    const first = await ask('Oi?', []);
    const second = await ask('Oi?', [{ suspectId: hodr.id, question: 'x', answer: 'y' }]);
    expect(first.answer).not.toBe(second.answer);
    expect((await ask('Oi?', [])).answer).toBe(first.answer);
  });

  it('never reveals a clue the suspect does not know', async () => {
    const reply = await ask('Foi você que lançou o dardo?', [], []);
    expect(reply.revealedClueId).toBeNull();
  });

  it('has a silent fallback for unknown cases', async () => {
    const reply = await dialogue.respond({
      caseId: CaseId('nao-existe'),
      briefing,
      suspect: hodr,
      question: 'Oi?',
      history: [],
      knownClues: [],
    });
    expect(reply).toEqual({ answer: 'Höðr observa você em silêncio.', revealedClueId: null });
  });
});

describe.each(ALL_CASES.map((c) => [c.title, c] as const))(
  'roteiro do caso "%s"',
  (_t, mysteryCase) => {
    const script = ALL_SCRIPTS[mysteryCase.id]!;

    it('exists and covers every suspect', () => {
      expect(script).toBeDefined();
      for (const suspect of mysteryCase.suspects) expect(script[suspect.id]).toBeDefined();
    });

    it('can reveal every testimony clue, and only from the right suspect', () => {
      for (const clue of mysteryCase.clues.filter((c) => c.source.kind === 'testimony')) {
        const owner = clue.source.kind === 'testimony' ? clue.source.suspectId : null;
        const revealedBy = Object.entries(script)
          .filter(([, s]) => s.reveals.some((r) => r.clueId === clue.id))
          .map(([suspectId]) => suspectId);
        expect(revealedBy).toEqual([owner]);
      }
    });

    it('uses keywords without accents and in lowercase (como o matcher espera)', () => {
      const keywords = Object.values(script).flatMap((s) => s.reveals.flatMap((r) => r.keywords));
      for (const k of keywords)
        expect(k).toBe(k.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
    });
  },
);
