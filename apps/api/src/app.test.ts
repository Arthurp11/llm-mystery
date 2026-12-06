import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from '@mystery/contracts';
import { buildApp } from './app.js';

describe('GET /api/health', () => {
  it('returns ok and matches the shared contract', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/health' });

    expect(res.statusCode).toBe(200);
    expect(HealthResponseSchema.parse(res.json())).toEqual({
      status: 'ok',
      game: 'Ragnarök Files',
      version: '0.2.0',
    });
  });
});
