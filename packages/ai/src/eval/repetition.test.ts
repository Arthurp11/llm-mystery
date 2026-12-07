import { describe, expect, it } from 'vitest';
import { repeatedOpenings, repetitionRate } from './repetition.js';

describe('repetitionRate', () => {
  it('is 0 when every answer is new', () => {
    expect(repetitionRate(['Eu estava no salão rindo.', 'Höðr lançou o dardo naquela hora.'])).toBe(
      0,
    );
  });

  it('catches a catchphrase repeated at the end of every answer', () => {
    const bordão = 'E onde estava o guardião?';
    const rate = repetitionRate([`Não fui eu. ${bordão}`, `Que absurdo. ${bordão}`]);
    // 2ª fala: "que absurdo e onde estava o guardiao" tem 4 quadrigramas, 2 já vistos
    expect(rate).toBeCloseTo(0.5);
  });

  it('ignores case, accents and punctuation', () => {
    expect(repetitionRate(['Ele está lá, todos viram!', 'ele esta la todos viram'])).toBe(1);
  });

  it('is 0 for a single answer or for answers shorter than 4 words', () => {
    expect(repetitionRate(['Uma fala só, longa o bastante.'])).toBe(0);
    expect(repetitionRate(['Sim.', 'Sim.'])).toBe(0);
  });
});

describe('repeatedOpenings', () => {
  it('counts answers that open like an earlier one', () => {
    const answers = ['Acho que foi Höðr.', 'Acho, que absurdo!', 'Por que eu?', 'Por que não?'];
    expect(repeatedOpenings(answers)).toBeCloseTo(2 / 3);
  });

  it('is 0 with fewer than two answers', () => {
    expect(repeatedOpenings(['Acho que sim.'])).toBe(0);
  });
});
