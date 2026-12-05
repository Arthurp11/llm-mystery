import { describe, expect, it } from 'vitest';
import { InvalidIdentifierError, InvestigationId, SuspectId } from './identifiers.js';

describe('identifiers', () => {
  it('accepts kebab-case slugs', () => {
    expect(SuspectId('loki')).toBe('loki');
    expect(SuspectId('frost-giant-2')).toBe('frost-giant-2');
  });

  it.each(['', 'Loki', 'höðr', 'two words', '-loki', 'loki-'])(
    'rejects invalid slug "%s"',
    (value) => {
      expect(() => SuspectId(value)).toThrow(InvalidIdentifierError);
    },
  );

  it('rejects an empty investigation id', () => {
    expect(() => InvestigationId('  ')).toThrow(InvalidIdentifierError);
  });
});
