import { describe, expect, it } from 'vitest';
import { partialStringField } from './partial-json.js';

describe('partialStringField', () => {
  it('reads a string that is still being generated', () => {
    expect(partialStringField('{"fala":"Eu esta', 'fala')).toBe('Eu esta');
  });

  it('stops at the closing quote once the field is complete', () => {
    expect(partialStringField('{"fala":"Eu estava.","emocao":"cal', 'fala')).toBe('Eu estava.');
  });

  it('returns empty while the key has not arrived yet', () => {
    expect(partialStringField('{"fa', 'fala')).toBe('');
    expect(partialStringField('', 'fala')).toBe('');
  });

  it('tolerates whitespace around the colon', () => {
    expect(partialStringField('{ "fala" : "Oi', 'fala')).toBe('Oi');
  });

  it('decodes escapes, including quotes inside the speech', () => {
    expect(partialStringField('{"fala":"Ele disse \\"não\\"\\nfim', 'fala')).toBe(
      'Ele disse "não"\nfim',
    );
    expect(partialStringField('{"fala":"V\\u00f6lva', 'fala')).toBe('Völva');
  });

  it('waits when an escape is cut in half', () => {
    expect(partialStringField('{"fala":"Oi\\', 'fala')).toBe('Oi');
    expect(partialStringField('{"fala":"V\\u00f', 'fala')).toBe('V');
  });

  it('agrees with JSON.parse at every prefix of a real answer', () => {
    const json = JSON.stringify({ fala: 'Höðr disse: "foi uma voz"!', emocao: 'triste' });
    let previous = '';
    for (let end = 0; end <= json.length; end++) {
      const partial = partialStringField(json.slice(0, end), 'fala');
      expect(partial.startsWith(previous)).toBe(true); // só cresce, nunca "volta atrás"
      previous = partial;
    }
    expect(previous).toBe('Höðr disse: "foi uma voz"!');
  });
});
