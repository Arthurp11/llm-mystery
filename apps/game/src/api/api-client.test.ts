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

  it('starts a drawn case, telling the API which one to avoid', async () => {
    const fetchFn = vi.fn(() => Promise.reject(new TypeError('offline')));
    const client = new ApiClient('/api', fetchFn);
    await client.start({ avoidCaseId: 'death-of-baldr' });
    await client.start();
    expect(fetchFn).toHaveBeenNthCalledWith(
      1,
      '/api/investigations',
      expect.objectContaining({ body: JSON.stringify({ avoidCaseId: 'death-of-baldr' }) }),
    );
    expect(fetchFn).toHaveBeenNthCalledWith(
      2,
      '/api/investigations',
      expect.objectContaining({ body: '{}' }),
    );
  });

  it('prepares an interrogation: 204 with no body is a success', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    const client = new ApiClient('/api', fetchFn);
    expect(await client.prepareInterrogation('inv 1', 'loki')).toEqual({
      ok: true,
      data: undefined,
    });
    expect(fetchFn).toHaveBeenCalledWith(
      '/api/investigations/inv%201/interrogations/prepare',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ suspectId: 'loki' }) }),
    );
  });

  it('prepareInterrogation never throws, even offline', async () => {
    const client = new ApiClient('/api', () => Promise.reject(new TypeError('offline')));
    expect(await client.prepareInterrogation('i', 'loki')).toEqual({
      ok: false,
      error: 'NETWORK_ERROR',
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
    expect(await client.start()).toEqual({ ok: false, error: 'NETWORK_ERROR' });
  });
});

/** Resposta SSE cujos bytes chegam em blocos de `size`: eventos cortados ao meio, como na rede. */
const sse = (events: object[], size = 9) => {
  const bytes = new TextEncoder().encode(
    events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
  );
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
      controller.close();
    },
  });
  return () =>
    Promise.resolve(
      new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    );
};

const result = {
  answer: 'Eu estava na ponte.',
  emotion: 'nervoso',
  newClue: null,
  remainingQuestions: 9,
};

describe('ApiClient.interrogateStream (SSE)', () => {
  it('delivers each piece of speech and then the final result', async () => {
    const client = new ApiClient(
      '/api',
      sse([
        { type: 'delta', text: 'Eu estava ' },
        { type: 'delta', text: 'na ponte.' },
        { type: 'done', result },
      ]),
    );
    const deltas: string[] = [];
    const res = await client.interrogateStream('i', 'heimdall', 'Onde?', (d) => deltas.push(d));
    expect(deltas).toEqual(['Eu estava ', 'na ponte.']);
    expect(res).toEqual({ ok: true, data: result });
  });

  it('returns the error event sent in the middle of the stream', async () => {
    const client = new ApiClient(
      '/api',
      sse([
        { type: 'delta', text: 'Eu...' },
        { type: 'error', error: 'SERVER_ERROR' },
      ]),
    );
    expect(await client.interrogateStream('i', 'freya', '?', () => {})).toEqual({
      ok: false,
      error: 'SERVER_ERROR',
    });
  });

  it('handles errors sent before the stream as a normal HTTP error', async () => {
    const client = new ApiClient('/api', () => json(409, { error: 'REPEATED_QUESTION' }));
    expect(await client.interrogateStream('i', 'loki', '?', () => {})).toEqual({
      ok: false,
      error: 'REPEATED_QUESTION',
    });
  });

  it('treats a stream that ends without the final event as a network failure', async () => {
    const client = new ApiClient('/api', sse([{ type: 'delta', text: 'Eu...' }]));
    expect(await client.interrogateStream('i', 'tyr', '?', () => {})).toEqual({
      ok: false,
      error: 'NETWORK_ERROR',
    });
  });
});
