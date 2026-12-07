import { describe, expect, it, vi } from 'vitest';
import type { SuspectDialogue, SuspectDialogueInput } from '@mystery/application';
import { LlmError } from '@mystery/ai';
import { FallbackSuspectDialogue } from './fallback-suspect-dialogue.js';

const input = {} as SuspectDialogueInput; // o decorator não olha a entrada, só repassa
const answering = (answer: string): SuspectDialogue => ({
  respond: () => Promise.resolve({ answer, revealedClueId: null }),
});
const failing = (error: Error): SuspectDialogue => ({ respond: () => Promise.reject(error) });

/** Um principal que só termina quando é abortado (simula o LLM preso na fila). */
const hanging: SuspectDialogue = {
  respond: (_input, options) =>
    new Promise((_resolve, reject) =>
      options?.signal?.addEventListener('abort', () => reject(options.signal!.reason)),
    ),
};

describe('FallbackSuspectDialogue', () => {
  it('uses the primary dialogue when it works', async () => {
    const dialogue = new FallbackSuspectDialogue(answering('LLM'), answering('roteiro'));
    expect((await dialogue.respond(input)).answer).toBe('LLM');
  });

  it('passes the streaming callback through to the primary', async () => {
    const primary: SuspectDialogue = {
      async respond(_input, options) {
        options?.onAnswerDelta?.('Oi');
        return { answer: 'Oi', revealedClueId: null };
      },
    };
    const deltas: string[] = [];
    await new FallbackSuspectDialogue(primary, answering('roteiro')).respond(input, {
      onAnswerDelta: (d) => deltas.push(d),
    });
    expect(deltas).toEqual(['Oi']);
  });

  it('falls back to the backup and reports the error when the LLM fails', async () => {
    const onFallback = vi.fn();
    const dialogue = new FallbackSuspectDialogue(
      failing(new LlmError('Ollama fora do ar')),
      answering('roteiro'),
      { onFallback },
    );
    expect((await dialogue.respond(input)).answer).toBe('roteiro');
    expect(onFallback).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Ollama fora do ar' }),
    );
  });

  it('does NOT hide bugs: errors that are not from the LLM are rethrown', async () => {
    const onFallback = vi.fn();
    const dialogue = new FallbackSuspectDialogue(
      failing(new TypeError('coverStory is undefined')),
      answering('roteiro'),
      { onFallback },
    );
    await expect(dialogue.respond(input)).rejects.toBeInstanceOf(TypeError);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('gives the whole primary ONE deadline, then falls back', async () => {
    const onFallback = vi.fn();
    const dialogue = new FallbackSuspectDialogue(hanging, answering('roteiro'), {
      timeoutMs: 10,
      onFallback,
    });
    expect((await dialogue.respond(input)).answer).toBe('roteiro');
    expect(onFallback).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Diálogo passou do prazo de 10 ms' }),
    );
  });

  it('does not answer with the backup when the caller gave up', async () => {
    const abort = new AbortController();
    const fallback = { respond: vi.fn() };
    const dialogue = new FallbackSuspectDialogue(hanging, fallback, { timeoutMs: 10_000 });
    const promise = dialogue.respond(input, { signal: abort.signal });
    abort.abort(new Error('jogador saiu'));
    await expect(promise).rejects.toThrow('jogador saiu');
    expect(fallback.respond).not.toHaveBeenCalled();
  });

  describe('warmUp', () => {
    const warming = (warmUp: () => Promise<void>): SuspectDialogue => ({
      ...answering('x'),
      warmUp,
    });

    it('passes the warm-up on to the primary', async () => {
      const warmUp = vi.fn(() => Promise.resolve());
      await new FallbackSuspectDialogue(warming(warmUp), answering('r')).warmUp(input);
      expect(warmUp).toHaveBeenCalledWith(input);
    });

    it('swallows LLM failures (it is only an optimization) but not bugs', async () => {
      const llmDown = warming(() => Promise.reject(new LlmError('Ollama fora')));
      await expect(
        new FallbackSuspectDialogue(llmDown, answering('r')).warmUp(input),
      ).resolves.toBe(undefined);
      const bug = warming(() => Promise.reject(new TypeError('bug')));
      await expect(new FallbackSuspectDialogue(bug, answering('r')).warmUp(input)).rejects.toThrow(
        TypeError,
      );
    });

    it('is fine when the primary cannot warm up', async () => {
      await expect(
        new FallbackSuspectDialogue(answering('x'), answering('r')).warmUp(input),
      ).resolves.toBeUndefined();
    });
  });
});
