import { describe, expect, it } from 'vitest';
import { errorMessage } from './error-messages.js';

describe('errorMessage', () => {
  it('translates known codes', () => {
    expect(errorMessage('REPEATED_QUESTION')).toBe('Você já fez essa pergunta a este suspeito.');
  });

  it('cites the clue rule that came from the API, not a hardcoded number', () => {
    expect(errorMessage('NOT_ENOUGH_CLUES', { minCluesToAccuse: 3 })).toMatch(/3 pistas/);
    expect(errorMessage('NOT_ENOUGH_CLUES')).toMatch(/mais pistas/);
  });

  it('has a fallback that still shows the code', () => {
    expect(errorMessage('SOMETHING_NEW')).toBe('Algo deu errado (SOMETHING_NEW).');
  });
});
