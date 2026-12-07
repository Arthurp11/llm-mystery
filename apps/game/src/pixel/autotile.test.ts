import { describe, expect, it } from 'vitest';
import type { AutoTile } from '../themes/theme.js';
import { resolveGround } from './autotile.js';

const water: AutoTile = {
  edges: { n: 'N', e: 'E', s: 'S', w: 'W', ne: 'NE', nw: 'NW', se: 'SE', sw: 'SW' },
  strips: { horizontal: ['H<', 'H', 'H>'], vertical: ['V^', 'V', 'Vv'] },
  joins: ['pier'],
};
const legend = { '.': 'grass', '~': 'water', '=': 'pier' };
const resolve = (rows: string[], auto: AutoTile = water) =>
  resolveGround({ rows, legend }, { water: auto });

describe('resolveGround (autotile)', () => {
  it('borders a pond on every side and keeps the middle', () => {
    expect(resolve(['.....', '.~~~.', '.~~~.', '.~~~.', '.....'])).toEqual([
      ['grass', 'grass', 'grass', 'grass', 'grass'],
      ['grass', 'NW', 'N', 'NE', 'grass'],
      ['grass', 'W', 'water', 'E', 'grass'],
      ['grass', 'SW', 'S', 'SE', 'grass'],
      ['grass', 'grass', 'grass', 'grass', 'grass'],
    ]);
  });

  it('uses strip pieces for a river one tile wide', () => {
    expect(resolve(['.~.', '.~.', '.~.'])[1]).toEqual(['grass', 'V', 'grass']);
    expect(resolve(['...', '~~~', '...'])[1]).toEqual(['H', 'H', 'H']);
    expect(resolve(['.....', '.~~~.', '.....'])[1]).toEqual(['grass', 'H<', 'H', 'H>', 'grass']);
  });

  it('treats the outside of the map as the same tile (no shore on the border)', () => {
    expect(resolve(['~~', '~~', '..'])).toEqual([
      ['water', 'water'],
      ['S', 'S'],
      ['grass', 'grass'],
    ]);
  });

  it('joins with the listed tiles (a pier over the sea is not a shore)', () => {
    expect(resolve(['~=~', '~=~'])).toEqual([
      ['water', 'pier', 'water'],
      ['water', 'pier', 'water'],
    ]);
  });

  it('uses inner corners where only the diagonal is different (where two paths meet)', () => {
    const withInner: AutoTile = { ...water, inner: { nw: 'iNW', ne: 'iNE', sw: 'iSW', se: 'iSE' } };
    // A célula do meio tem os 4 lados de água e a grama só na diagonal.
    expect(resolve(['~~~', '~~~', '~~.'], withInner)[1]).toEqual(['water', 'iSE', 'S']);
    expect(resolve(['.~~', '~~~', '~~~'], withInner)[1]).toEqual(['N', 'iNW', 'water']);
    // Sem peças de canto interno no tema, fica o miolo (como antes).
    expect(resolve(['~~~', '~~~', '~~.'])[1]![1]).toBe('water');
  });

  it('falls back to the middle for strips when the theme has no strip pieces', () => {
    const noStrips: AutoTile = { edges: water.edges, joins: water.joins };
    expect(resolve(['.~.'], noStrips)[0]).toEqual(['grass', 'water', 'grass']);
  });
});
