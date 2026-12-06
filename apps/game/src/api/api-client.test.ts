import { describe, expect, it, vi } from 'vitest';
import { ApiClient } from './api-client.js';

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('ApiClient', () => {
  it('sends a POST with JSON and returns validated data', async () => {
    const fetchFn = vi.fn(() =>
      json(200, { clue: { id: 'red-hair', title: 'Fios', description: '...' }, isNew: true }),
    );
    const client = new ApiClient('/api', fetchFn);

    const result = await client.examine('inv 1', 'red-hair');

    expect(result).toEqual({
      ok: true,
      data: { clue: { id: 'red-hair', title: 'Fios', description: '...' }, isNew: true },
    });
    expect(fetchFn).toHaveBeenCalledWith('/api/investigations/inv%201/examinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clueId: 'red-hair' }),
    });
  });

  it('returns the API error code', async () => {
    const client = new ApiClient('/api', () => json(409, { error: 'NOT_ENOUGH_CLUES' }));
    expect(await client.accuse('i', 'loki', 'x')).toEqual({ ok: false, error: 'NOT_ENOUGH_CLUES' });
  });

  it('turns 5xx responses into SERVER_ERROR', async () => {
    const client = new ApiClient('/api', () =>
      json(500, { statusCode: 500, error: 'Internal Server Error', message: 'boom' }),
    );
    expect(await client.examine('i', 'red-hair')).toEqual({ ok: false, error: 'SERVER_ERROR' });
  });

  it('does not mistake a framework error for a contract code', async () => {
    const client = new ApiClient('/api', () =>
      json(400, { statusCode: 400, error: 'Bad Request', message: 'Unexpected end of JSON' }),
    );
    expect(await client.examine('i', 'red-hair')).toEqual({
      ok: false,
      error: 'INVALID_RESPONSE',
    });
  });

  it('detects a response that breaks the contract', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const client = new ApiClient('/api', () => json(200, { answer: 42 }));
    expect(await client.interrogate('i', 'loki', 'oi')).toEqual({
      ok: false,
      error: 'INVALID_RESPONSE',
    });
  });

  it('turns network failures into NETWORK_ERROR', async () => {
    const client = new ApiClient('/api', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await client.start('death-of-baldr')).toEqual({ ok: false, error: 'NETWORK_ERROR' });
  });
});
