import { describe, expect, it } from 'vitest';
import { GAME_TITLE } from './index.js';

describe('domain', () => {
  it('exposes the game title', () => {
    expect(GAME_TITLE).toBe('Ragnarök Files');
  });
});
