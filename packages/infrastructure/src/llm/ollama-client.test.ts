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

  it('reports the usage of each call (tokens read and generated, in ms), streaming or not', async () => {
    const metrics = {
      done: true,
      prompt_eval_count: 350,
      prompt_eval_duration: 1_800_000_000,
      eval_count: 45,
      eval_duration: 2_200_000_000,
      load_duration: 5_000_000,
    };
    const usage = vi.fn();
    const withUsage = (fetchFn: FetchFn) =>
      new OllamaClient({
        baseUrl: 'http://o',
        model: 'm',
        timeoutMs: 1000,
        fetchFn,
        onUsage: usage,
      });
    const expected = {
      promptTokens: 350,
      promptMs: 1800,
      outputTokens: 45,
      outputMs: 2200,
      loadMs: 5,
    };

    const content = '{"fala":"Oi","pistaRevelada":null}';
    await withUsage(
      vi.fn<FetchFn>(() => Promise.resolve(Response.json({ message: { content }, ...metrics }))),
    ).generateObject(request);
    expect(usage).toHaveBeenLastCalledWith(expected);

    const ndjson = `${JSON.stringify({ message: { content }, done: false })}\n${JSON.stringify({ message: { content: '' }, ...metrics })}\n`;
    await withUsage(vi.fn<FetchFn>(() => Promise.resolve(new Response(ndjson)))).generateObject({
      ...request,
      onPartialJson: () => {},
    });
    expect(usage).toHaveBeenCalledTimes(2); // uma vez por chamada, só na linha final
    expect(usage).toHaveBeenLastCalledWith(expected);
  });

  it('prefill: reads the prompt asking for a single token, with no `format`', async () => {
    const fetchFn = vi.fn<FetchFn>(() =>
      Promise.resolve(Response.json({ message: { content: 'O' }, done: true })),
    );
    await client(fetchFn).prefill({ messages: [{ role: 'system', content: 'Você é Loki.' }] });
    const body = JSON.parse(fetchFn.mock.calls[0]![1]!.body as string);
    expect(body).toMatchObject({
      model: 'qwen3:8b',
      messages: [{ role: 'system', content: 'Você é Loki.' }],
      stream: false,
      options: { num_predict: 1 },
    });
    expect(body.format).toBeUndefined();
  });

  it('prefill: a failure is an LlmError, like any other call', async () => {
    const fetchFn = vi.fn<FetchFn>(() => Promise.reject(new TypeError('fetch failed')));
    await expect(client(fetchFn).prefill({ messages: [] })).rejects.toBeInstanceOf(LlmError);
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

  describe('chatWithTools (tool calling)', () => {
    const tool = {
      name: 'lembrar',
      description: 'Busca na memória.',
      parameters: z.object({ assunto: z.string() }),
    };
    const answer = (message: object) =>
      vi.fn<FetchFn>(() => Promise.resolve(Response.json({ message })));

    it('sends the tools as JSON Schema, without `format`', async () => {
      const fetchFn = answer({ content: 'Oi' });
      await client(fetchFn).chatWithTools({
        messages: request.messages,
        tools: [tool],
        temperature: 0,
      });
      const body = JSON.parse(fetchFn.mock.calls[0]![1]!.body as string);
      expect(body.format).toBeUndefined();
      expect(body.tools).toEqual([
        {
          type: 'function',
          function: {
            name: 'lembrar',
            description: 'Busca na memória.',
            parameters: {
              type: 'object',
              properties: { assunto: { type: 'string' } },
              required: ['assunto'],
              additionalProperties: false,
            },
          },
        },
      ]);
    });

    it('returns the tool calls the model asked for (arguments as object or as JSON text)', async () => {
      const fetchFn = answer({
        content: '',
        tool_calls: [
          { function: { name: 'lembrar', arguments: { assunto: 'Fenrir' } } },
          { function: { name: 'lembrar', arguments: '{"assunto":"Tyr"}' } },
        ],
      });
      const turn = await client(fetchFn).chatWithTools({
        messages: [],
        tools: [tool],
        temperature: 0,
      });
      expect(turn).toEqual({
        content: '',
        toolCalls: [
          { name: 'lembrar', arguments: { assunto: 'Fenrir' } },
          { name: 'lembrar', arguments: { assunto: 'Tyr' } },
        ],
      });
    });

    it('translates tool messages to the Ollama format (tool_calls, tool_name)', async () => {
      const fetchFn = answer({ content: 'Foi o Gleipnir.' });
      await client(fetchFn).chatWithTools({
        messages: [
          {
            role: 'assistant',
            content: '',
            toolCalls: [{ name: 'lembrar', arguments: { assunto: 'x' } }],
          },
          { role: 'tool', toolName: 'lembrar', content: 'resultado' },
        ],
        tools: [tool],
        temperature: 0,
      });
      expect(JSON.parse(fetchFn.mock.calls[0]![1]!.body as string).messages).toEqual([
        {
          role: 'assistant',
          content: '',
          tool_calls: [{ function: { name: 'lembrar', arguments: { assunto: 'x' } } }],
        },
        { role: 'tool', tool_name: 'lembrar', content: 'resultado' },
      ]);
    });

    it('echoes broken-JSON arguments back as an object, so the model can correct itself', async () => {
      // 1ª volta: o modelo manda JSON quebrado; guardamos o texto (o zod do agente recusa).
      const broken = await client(
        answer({
          content: '',
          tool_calls: [{ function: { name: 'lembrar', arguments: '{assunto: Fenrir' } }],
        }),
      ).chatWithTools({ messages: [], tools: [tool], temperature: 0 });
      expect(broken.toolCalls[0]!.arguments).toBe('{assunto: Fenrir');

      // 2ª volta: a chamada volta ao Ollama no histórico, e ele exige um OBJETO ali.
      const fetchFn = answer({ content: 'ok' });
      await client(fetchFn).chatWithTools({
        messages: [
          { role: 'assistant', content: '', toolCalls: broken.toolCalls },
          { role: 'tool', toolName: 'lembrar', content: 'ERRO: argumentos inválidos' },
        ],
        tools: [tool],
        temperature: 0,
      });
      const sent = JSON.parse(fetchFn.mock.calls[0]![1]!.body as string).messages;
      expect(sent[0].tool_calls[0].function.arguments).toEqual({});
    });

    it('turns an unexpected response into LlmError', async () => {
      const fetchFn = vi.fn<FetchFn>(() => Promise.resolve(Response.json({ nada: true })));
      await expect(
        client(fetchFn).chatWithTools({ messages: [], tools: [tool], temperature: 0 }),
      ).rejects.toBeInstanceOf(LlmError);
    });
  });
});
