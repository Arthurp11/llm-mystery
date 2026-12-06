import { describe, expect, it, vi } from 'vitest';
import { LlmError } from '@mystery/ai';
import { OllamaEmbedder } from './ollama-embedder.js';

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** Simula o /api/embed: um vetor [tamanho do texto] por entrada. */
const fakeOllama = () =>
  vi.fn<FetchFn>((_url, init) => {
    const { input } = JSON.parse(init!.body as string) as { input: string[] };
    return Promise.resolve(Response.json({ embeddings: input.map((t) => [t.length]) }));
  });

const embedder = (fetchFn: FetchFn, extra = {}) =>
  new OllamaEmbedder({
    baseUrl: 'http://ollama/',
    model: 'emb',
    timeoutMs: 1000,
    fetchFn,
    ...extra,
  });

const inputsOf = (fetchFn: ReturnType<typeof fakeOllama>) =>
  fetchFn.mock.calls.map(([, init]) => JSON.parse(init!.body as string).input);

describe('OllamaEmbedder', () => {
  it('posts to /api/embed and returns one vector per text, in order', async () => {
    const fetchFn = fakeOllama();
    expect(await embedder(fetchFn).embed(['a', 'bbb'], 'document')).toEqual([[1], [3]]);
    expect(fetchFn.mock.calls[0]![0]).toBe('http://ollama/api/embed');
  });

  it('formats only QUERIES (asymmetric models), never documents', async () => {
    const fetchFn = fakeOllama();
    const e = embedder(fetchFn, { formatQuery: (q: string) => `Q:${q}` });
    await e.embed(['oi'], 'query');
    await e.embed(['oi'], 'document');
    expect(inputsOf(fetchFn)).toEqual([['Q:oi'], ['oi']]);
  });

  it('sends big inputs in batches', async () => {
    const fetchFn = fakeOllama();
    const vectors = await embedder(fetchFn, { batchSize: 2 }).embed(['a', 'b', 'c'], 'document');
    expect(inputsOf(fetchFn)).toEqual([['a', 'b'], ['c']]);
    expect(vectors).toHaveLength(3);
  });

  it('rejects a response with the wrong number of vectors', async () => {
    const fetchFn = vi.fn<FetchFn>(() => Promise.resolve(Response.json({ embeddings: [[1]] })));
    await expect(embedder(fetchFn).embed(['a', 'b'], 'document')).rejects.toBeInstanceOf(LlmError);
  });

  it('turns HTTP errors into LlmError (e.g. model not downloaded)', async () => {
    const fetchFn = vi.fn<FetchFn>(() =>
      Promise.resolve(new Response('not found', { status: 404 })),
    );
    await expect(embedder(fetchFn).embed(['a'], 'query')).rejects.toThrow(/404/);
  });
});
