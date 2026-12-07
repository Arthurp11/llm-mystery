import { beforeEach, describe, expect, it } from 'vitest';
import { Investigation } from './investigation.js';
import { INVESTIGATION_RULES } from './rules.js';
import { CaseId, ClueId, InvestigationId, SuspectId } from './shared/identifiers.js';
import { buildCase, ids } from './testing/fixtures.js';

const mysteryCase = buildCase();

// Cada chamada gera uma pergunta diferente, para não esbarrar na regra REPEATED_QUESTION.
let questionCounter = 0;
const ask = (
  inv: Investigation,
  revealedClueId: ClueId | null = null,
  suspectId = ids.loki,
  question = `Pergunta número ${++questionCounter}?`,
) => inv.interrogate(mysteryCase, { suspectId, question, answer: '...', revealedClueId });

const discoverTwoClues = (inv: Investigation) => {
  inv.examineClue(mysteryCase, ids.sceneClue);
  inv.examineClue(mysteryCase, ids.otherSceneClue);
};

describe('Investigation', () => {
  let inv: Investigation;

  beforeEach(() => {
    questionCounter = 0; // cada teste começa igual, independente da ordem
    inv = Investigation.start(InvestigationId('inv-1'), mysteryCase);
  });

  it('starts in progress, with no clues and all questions available', () => {
    expect(inv.currentStatus).toBe('in_progress');
    expect(inv.discoveredClues).toEqual([]);
    expect(inv.remainingQuestions).toBe(INVESTIGATION_RULES.maxInterrogations);
  });

  describe('checkCanTalkTo (antes de existir a pergunta)', () => {
    it('returns the suspect while the game is open and questions remain', () => {
      expect(inv.checkCanTalkTo(mysteryCase, ids.loki)).toMatchObject({
        ok: true,
        value: { id: ids.loki },
      });
    });

    it('rejects an unknown suspect, no questions left and a closed game', () => {
      expect(inv.checkCanTalkTo(mysteryCase, SuspectId('odin'))).toEqual({
        ok: false,
        error: 'UNKNOWN_SUSPECT',
      });
      for (let i = 0; i < INVESTIGATION_RULES.maxInterrogations; i++) ask(inv);
      expect(inv.checkCanTalkTo(mysteryCase, ids.loki)).toEqual({
        ok: false,
        error: 'NO_QUESTIONS_LEFT',
      });

      const other = Investigation.start(InvestigationId('inv-2'), mysteryCase);
      discoverTwoClues(other);
      other.accuse(mysteryCase, { suspectId: ids.hodr, reasoning: 'Foi ele.' });
      expect(other.checkCanTalkTo(mysteryCase, ids.loki)).toEqual({
        ok: false,
        error: 'INVESTIGATION_CLOSED',
      });
    });
  });

  describe('interrogate', () => {
    it('records the question and spends one question', () => {
      expect(ask(inv)).toEqual({ ok: true, value: { newClue: null } });
      expect(inv.remainingQuestions).toBe(INVESTIGATION_RULES.maxInterrogations - 1);
      expect(inv.historyWith(ids.loki)).toHaveLength(1);
      expect(inv.historyWith(ids.hodr)).toHaveLength(0);
    });

    it('discovers a clue when the suspect reveals their own testimony', () => {
      const result = ask(inv, ids.lokiTestimony);
      expect(result.ok && result.value.newClue?.id).toBe(ids.lokiTestimony);
      expect(inv.discoveredClues).toEqual([ids.lokiTestimony]);
    });

    it('ignores a "revealed" clue that is not a testimony of this suspect (guardrail contra alucinação)', () => {
      ask(inv, ids.hodrTestimony); // Loki "revelando" testemunho do Höðr
      ask(inv, ids.sceneClue); // pista de cenário não vem de interrogatório
      ask(inv, ClueId('nao-existe'));
      expect(inv.discoveredClues).toEqual([]);
    });

    it('does not count the same clue twice', () => {
      ask(inv, ids.lokiTestimony);
      const again = ask(inv, ids.lokiTestimony);
      expect(again.ok && again.value.newClue).toBeNull();
      expect(inv.discoveredClues).toEqual([ids.lokiTestimony]);
    });

    it.each([
      ['UNKNOWN_SUSPECT', SuspectId('odin'), 'Oi?'],
      ['EMPTY_QUESTION', ids.loki, '   '],
      ['EMPTY_QUESTION', ids.loki, '?'],
      ['EMPTY_QUESTION', ids.loki, '...!?'],
      ['EMPTY_QUESTION', ids.loki, '🤔'],
      ['EMPTY_QUESTION', ids.loki, '❤️'], // emoji + seletor de variação invisível
      ['EMPTY_QUESTION', ids.loki, '👨‍👩‍👧'], // emojis unidos por ZWJ invisível
      ['QUESTION_TOO_LONG', ids.loki, 'a'.repeat(INVESTIGATION_RULES.maxQuestionLength + 1)],
    ])('rejects with %s', (error, suspectId, question) => {
      const result = inv.interrogate(mysteryCase, {
        suspectId,
        question,
        answer: '',
        revealedClueId: null,
      });
      expect(result).toEqual({ ok: false, error });
      expect(inv.remainingQuestions).toBe(INVESTIGATION_RULES.maxInterrogations);
    });

    it(`allows exactly ${INVESTIGATION_RULES.maxInterrogations} questions before Ragnarök`, () => {
      for (let i = 0; i < INVESTIGATION_RULES.maxInterrogations; i++) {
        expect(ask(inv).ok).toBe(true);
      }
      expect(inv.remainingQuestions).toBe(0);
      expect(ask(inv)).toEqual({ ok: false, error: 'NO_QUESTIONS_LEFT' });
    });

    describe('repeated questions', () => {
      it('rejects the same question to the same suspect, without spending a question', () => {
        ask(inv, null, ids.loki, 'Onde você estava?');
        expect(ask(inv, null, ids.loki, 'Onde você estava?')).toEqual({
          ok: false,
          error: 'REPEATED_QUESTION',
        });
        expect(inv.remainingQuestions).toBe(INVESTIGATION_RULES.maxInterrogations - 1);
      });

      it.each([
        ['maiúsculas', 'ONDE VOCÊ ESTAVA?'],
        ['espaços extras', '  Onde   você estava?  '],
        ['pontuação', 'Onde você estava!!'],
        ['símbolos e emoji', 'Onde você estava? 🤔'],
        ['emoji composto', 'Onde você estava? 👨‍👩‍👧'],
        // "ê" decomposto: "e" + acento combinante (U+0302), como alguns teclados/colar geram
        ['unicode decomposto', 'Onde você estava?'],
      ])('treats variations as the same question (%s)', (_variation, repeated) => {
        ask(inv, null, ids.loki, 'Onde você estava?');
        expect(ask(inv, null, ids.loki, repeated)).toEqual({
          ok: false,
          error: 'REPEATED_QUESTION',
        });
      });

      it('allows the same question to a DIFFERENT suspect', () => {
        ask(inv, null, ids.loki, 'Onde você estava?');
        expect(ask(inv, null, ids.hodr, 'Onde você estava?').ok).toBe(true);
      });

      it('allows a different question to the same suspect', () => {
        ask(inv, null, ids.loki, 'Onde você estava?');
        expect(ask(inv, null, ids.loki, 'Com quem você estava?').ok).toBe(true);
      });
    });
  });

  describe('examineClue', () => {
    it('discovers a scene clue, and examining again is not an error', () => {
      expect(inv.examineClue(mysteryCase, ids.sceneClue)).toMatchObject({
        ok: true,
        value: { isNew: true },
      });
      expect(inv.examineClue(mysteryCase, ids.sceneClue)).toMatchObject({
        ok: true,
        value: { isNew: false },
      });
      expect(inv.discoveredClues).toEqual([ids.sceneClue]);
    });

    it('rejects testimony clues (they come from interrogations)', () => {
      expect(inv.examineClue(mysteryCase, ids.lokiTestimony)).toEqual({
        ok: false,
        error: 'CLUE_NOT_EXAMINABLE',
      });
    });

    it('rejects unknown clues', () => {
      expect(inv.examineClue(mysteryCase, ClueId('nao-existe'))).toEqual({
        ok: false,
        error: 'UNKNOWN_CLUE',
      });
    });
  });

  describe('accuse', () => {
    const accuse = (suspectId = ids.loki, reasoning = 'O cabelo ruivo e o dardo de visco.') =>
      inv.accuse(mysteryCase, { suspectId, reasoning });

    it(`requires at least ${INVESTIGATION_RULES.minCluesToAccuse} clues`, () => {
      inv.examineClue(mysteryCase, ids.sceneClue);
      expect(accuse()).toEqual({ ok: false, error: 'NOT_ENOUGH_CLUES' });
      expect(inv.currentStatus).toBe('in_progress');
    });

    it('solves the case with the right culprit', () => {
      discoverTwoClues(inv);
      expect(accuse(ids.loki)).toEqual({ ok: true, value: { correct: true } });
      expect(inv.currentStatus).toBe('solved');
    });

    it('fails the case with the wrong culprit (errou, perdeu)', () => {
      discoverTwoClues(inv);
      expect(accuse(ids.hodr)).toEqual({ ok: true, value: { correct: false } });
      expect(inv.currentStatus).toBe('failed');
    });

    it('requires a reasoning', () => {
      discoverTwoClues(inv);
      expect(accuse(ids.loki, '  ')).toEqual({ ok: false, error: 'EMPTY_REASONING' });
    });

    it('closes the investigation: no more actions after accusing', () => {
      discoverTwoClues(inv);
      accuse(ids.hodr);
      expect(accuse(ids.loki)).toEqual({ ok: false, error: 'INVESTIGATION_CLOSED' });
      expect(ask(inv)).toEqual({ ok: false, error: 'INVESTIGATION_CLOSED' });
      expect(inv.examineClue(mysteryCase, ids.sceneClue)).toEqual({
        ok: false,
        error: 'INVESTIGATION_CLOSED',
      });
    });
  });

  it('refuses to be played with a different case', () => {
    const otherCase = buildCase({ id: CaseId('other-case') });
    expect(inv.examineClue(otherCase, ids.sceneClue)).toEqual({
      ok: false,
      error: 'CASE_MISMATCH',
    });
  });

  describe('snapshot', () => {
    it('restores exactly the same state', () => {
      discoverTwoClues(inv);
      ask(inv, ids.lokiTestimony);
      const restored = Investigation.restore(inv.toSnapshot());
      expect(restored.toSnapshot()).toEqual(inv.toSnapshot());
    });

    it('does not leak internal state through the snapshot', () => {
      const snapshot = inv.toSnapshot();
      (snapshot.discoveredClueIds as ClueId[]).push(ids.sceneClue);
      expect(inv.discoveredClues).toEqual([]);
    });
  });
});
