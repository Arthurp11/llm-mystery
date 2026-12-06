import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { LlmError } from '@mystery/ai';
import { OllamaClient } from './ollama-client.js';

const schema = z.object({ fala: z.string(), pistaRevelada: z.enum(['a', 'b']).nullable() });
const request = {
  messages: [{ role: 'user' as const, content: 'Oi?' }],
  schema,
  temperature: 0.7,
};

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** Simula o /api/chat do Ollama: o conteúdo da mensagem é o JSON gerado pelo modelo. */
const chat = (content: string, status = 200) =>
  vi.fn<FetchFn>(() =>
    Promise.resolve(
      new Response(JSON.stringify({ message: { role: 'assistant', content } }), { status }),
    ),
  );

const client = (fetchFn: FetchFn) =>
  new OllamaClient({ baseUrl: 'http://ollama', model: 'qwen3:8b', timeoutMs: 1000, fetchFn });

describe('OllamaClient', () => {
  it('sends the schema as `format` and returns the validated object', async () => {
    const fetchFn = chat('{"fala":"Olá, völva.","pistaRevelada":null}');
    const result = await client(fetchFn).generateObject(request);
    expect(result).toEqual({ fala: 'Olá, völva.', pistaRevelada: null });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('http://ollama/api/chat');
    const body = JSON.parse(init!.body as string);
    expect(body).toMatchObject({
      model: 'qwen3:8b',
      stream: false,
      think: false,
      options: { temperature: 0.7 },
      messages: request.messages,
    });
    expect(body.format).toEqual(z.toJSONSchema(schema));
  });

  it('tolerates a trailing slash in the base URL', async () => {
    const fetchFn = chat('{"fala":"Oi","pistaRevelada":null}');
    await new OllamaClient({
      baseUrl: 'http://ollama/',
      model: 'qwen3:8b',
      timeoutMs: 1000,
      fetchFn,
    }).generateObject(request);
    expect(fetchFn.mock.calls[0]![0]).toBe('http://ollama/api/chat');
  });

  it('rejects with the caller reason (not LlmError) when the caller cancels', async () => {
    const abort = new AbortController();
    const fetchFn = vi.fn<FetchFn>((_url, init) => {
      abort.abort(new Error('jogador saiu'));
      return Promise.reject(init!.signal!.reason);
    });
    const promise = client(fetchFn).generateObject({ ...request, signal: abort.signal });
    await expect(promise).rejects.toThrow('jogador saiu');
    await expect(promise).rejects.not.toBeInstanceOf(LlmError);
  });

  it('rejects JSON that breaks the schema (never trust the boundary)', async () => {
    const fetchFn = chat('{"fala":"Foi Loki","pistaRevelada":"z"}');
    await expect(client(fetchFn).generateObject(request)).rejects.toBeInstanceOf(LlmError);
  });

  it('rejects content that is not JSON', async () => {
    await expect(client(chat('Olá!')).generateObject(request)).rejects.toThrow(/JSON válido/);
  });

  it('turns HTTP errors into LlmError (e.g. model not downloaded)', async () => {
    const fetchFn = vi.fn<FetchFn>(() =>
      Promise.resolve(new Response('{"error":"model not found"}', { status: 404 })),
    );
    await expect(client(fetchFn).generateObject(request)).rejects.toThrow(/404/);
  });

  it('streams: reads NDJSON lines (even split across chunks) and reports partial JSON', async () => {
    // O que o Ollama manda com stream:true: um JSON por linha, cada um com um pedaço.
    const ndjson = [
      '{"message":{"content":"{\\"fala\\":\\"Olá"},"done":false}\n',
      '{"message":{"content":", völva\\",\\"pistaRevelada\\":null}"},"done":false}\n',
      '{"message":{"content":""},"done":true}\n',
    ].join('');
    // Corta os bytes em blocos de 7: linhas chegam partidas ao meio, como na rede de verdade.
    const bytes = new TextEncoder().encode(ndjson);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7));
        controller.close();
      },
    });
    const fetchFn = vi.fn<FetchFn>(() => Promise.resolve(new Response(body)));
    const partials: string[] = [];

    const result = await client(fetchFn).generateObject({
      ...request,
      onPartialJson: (json) => partials.push(json),
    });

    expect(result).toEqual({ fala: 'Olá, völva', pistaRevelada: null });
    expect(partials).toEqual(['{"fala":"Olá', '{"fala":"Olá, völva","pistaRevelada":null}']);
    expect(JSON.parse(fetchFn.mock.calls[0]![1]!.body as string).stream).toBe(true);
  });

  it('turns an error line in the stream into LlmError', async () => {
    const fetchFn = vi.fn<FetchFn>(() =>
      Promise.resolve(new Response('{"error":"model ran out of memory"}\n')),
    );
    await expect(
      client(fetchFn).generateObject({ ...request, onPartialJson: () => {} }),
    ).rejects.toThrow(/out of memory/);
  });

  it('sends sampling and the token cap as Ollama options', async () => {
    const fetchFn = chat('{"fala":"Oi","pistaRevelada":null}');
    await client(fetchFn).generateObject({
      ...request,
      sampling: { topP: 0.8, topK: 20 },
      maxTokens: 300,
    });
    const body = JSON.parse(fetchFn.mock.calls[0]![1]!.body as string);
    expect(body.options).toEqual({ temperature: 0.7, top_p: 0.8, top_k: 20, num_predict: 300 });
  });

  it('tells a timeout apart from Ollama being off', async () => {
    const fetchFn = vi.fn<FetchFn>(() =>
      Promise.reject(new DOMException('The operation was aborted', 'TimeoutError')),
    );
    await expect(client(fetchFn).generateObject(request)).rejects.toThrow(
      /não respondeu em 1000 ms/,
    );
  });

  it('turns network failures into LlmError (Ollama is off)', async () => {
    const fetchFn = vi.fn<FetchFn>(() => Promise.reject(new TypeError('fetch failed')));
    await expect(client(fetchFn).generateObject(request)).rejects.toThrow(/inacessível/);
  });
});
