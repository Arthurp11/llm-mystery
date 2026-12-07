import { describe, expect, it } from 'vitest';
import { GameSession } from './game-session.js';

const clue = { id: 'guided-hand', title: 'A mão guiada', description: '...' };
const session = () =>
  new GameSession({
    investigationId: 'inv-1',
    caseId: 'death-of-baldr',
    themeId: 'norse',
    caseTitle: 'Caso',
    victim: 'Baldr',
    summary: '...',
    suspects: [{ id: 'hodr', name: 'Höðr', role: 'deus' }],
    examinables: [],
    maxQuestions: 15,
    minCluesToAccuse: 2,
  });

describe('GameSession', () => {
  it('records a dialogue and mirrors the remaining questions from the API', () => {
    const s = session();
    const newClue = s.recordInterrogation('hodr', 'Lançou?', {
      answer: 'Fui eu...',
      emotion: 'vergonha',
      newClue: clue,
      remainingQuestions: 14,
    });
    expect(newClue).toEqual(clue);
    expect(s.remainingQuestions).toBe(14);
    expect(s.dialogueWith('hodr')).toEqual([
      { question: 'Lançou?', answer: 'Fui eu...', emotion: 'vergonha' },
    ]);
    expect(s.discoveredClues).toEqual([clue]);
  });

  it('does not duplicate clues examined twice', () => {
    const s = session();
    s.recordExamination({ clue, isNew: true });
    s.recordExamination({ clue, isNew: false });
    expect(s.discoveredClues).toHaveLength(1);
  });
});
