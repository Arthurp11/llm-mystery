import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { LlmError, type LlmClient, type LlmUsage } from '../llm-client.js';
import { FakeLlmClient } from '../testing/fake-llm-client.js';
import { TracingLlmClient, type LlmSpan, type Span } from './tracing-llm-client.js';

const usage: LlmUsage = {
  promptTokens: 900,
  promptMs: 400,
  outputTokens: 40,
  outputMs: 2000,
  loadMs: 0,
};

/** Um LLM que reporta o uso, como o Ollama faz, e avança o relógio falso. */
function reportingLlm(clock: { t: number }, reply: unknown): LlmClient {
  const fake = new FakeLlmClient([reply]);
  return {
    chatWithTools: (r) => fake.chatWithTools(r),
    generateObject: async (request) => {
      clock.t += 300; // 1º pedaço depois de 300 ms
      const result = await fake.generateObject(request);
      clock.t += 2100;
      request.onUsage?.(usage);
      return result;
    },
  };
}

function setup(inner: (clock: { t: number }) => LlmClient) {
  const clock = { t: 1_000 };
  const spans: Span[] = [];
  const traced = new TracingLlmClient(
    inner(clock),
    { record: (s) => spans.push(s) },
    {
      model: 'qwen3:8b',
      currentTraceId: () => 'abc123',
      now: () => clock.t,
    },
  );
  return { traced, spans };
}

describe('TracingLlmClient', () => {
  it('registra etapa, versão, trace, tempos e tokens, sem mudar o resultado', async () => {
    const { traced, spans } = setup((clock) => reportingLlm(clock, { fala: 'Oi' }));
    const chunks: string[] = [];
    const seen: LlmUsage[] = [];

    const result = await traced.generateObject({
      messages: [{ role: 'user', content: 'x' }],
      schema: z.object({ fala: z.string() }),
      temperature: 0.7,
      trace: { step: 'speech', promptVersion: 'speech-v4' },
      onPartialJson: (json) => chunks.push(json),
      onUsage: (u) => seen.push(u),
    });

    expect(result).toEqual({ fala: 'Oi' });
    expect(chunks.length).toBeGreaterThan(0); // o streaming continua chegando a quem chamou
    expect(seen).toEqual([usage]); // e o uso também
    expect(spans).toEqual([
      expect.objectContaining<Partial<LlmSpan>>({
        kind: 'llm',
        traceId: 'abc123',
        step: 'speech',
        promptVersion: 'speech-v4',
        model: 'qwen3:8b',
        operation: 'generateObject',
        ms: 2400,
        firstChunkMs: 300,
        usage,
        ok: true,
      }),
    ]);
  });

  it('registra a falha e repassa o erro, sem engolir', async () => {
    const { traced, spans } = setup(() => new FakeLlmClient([]));
    await expect(
      traced.generateObject({
        messages: [],
        schema: z.object({}),
        temperature: 0,
        trace: { step: 'reveal' },
      }),
    ).rejects.toBeInstanceOf(LlmError);
    expect(spans[0]).toMatchObject({ step: 'reveal', ok: false, error: expect.any(String) });
  });

  it('sem prefill no provedor, continua sem prefill (o aquecimento é pulado)', () => {
    const noPrefill: LlmClient = {
      generateObject: () => Promise.reject(new Error('x')),
      chatWithTools: () => Promise.reject(new Error('x')),
    };
    expect(setup(() => noPrefill).traced.prefill).toBeUndefined();
    expect(setup(() => new FakeLlmClient([])).traced.prefill).toBeTypeOf('function');
  });
});
