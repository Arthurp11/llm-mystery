import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from './index.js';

describe('HealthResponseSchema', () => {
  it('accepts a valid payload', () => {
    expect(HealthResponseSchema.parse({ status: 'ok', game: 'x', version: '0.1.0' })).toEqual({
      status: 'ok',
      game: 'x',
      version: '0.1.0',
    });
  });

  it('rejects a payload without version', () => {
    expect(() => HealthResponseSchema.parse({ status: 'ok', game: 'x' })).toThrow();
  });

  it('rejects an invalid payload', () => {
    expect(() => HealthResponseSchema.parse({ status: 'down' })).toThrow();
  });
});
