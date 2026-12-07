import { describe, expect, it, vi } from 'vitest';
import type { SuspectDialogueInput } from '@mystery/application';
import { buildCase, ids } from '@mystery/domain/testing';
import { ChainedSuspectDialogue } from '../chained-suspect-dialogue.js';
import type { GenerateObjectRequest, LlmClient } from '../llm-client.js';
import { FakeLlmClient } from '../testing/fake-llm-client.js';
import { ConversationMemory } from './conversation-memory.js';

const mysteryCase = buildCase();
const loki = mysteryCase.findSuspect(ids.loki)!;
const turns = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    suspectId: loki.id,
    question: `P${i + 1}?`,
    answer: `R${i + 1}.`,
  }));

/** Um LLM que nunca termina sozinho: só para quando cancelado (um resumo "na fila"). */
const stuckLlm = () => {
  const requests: GenerateObjectRequest<never>[] = [];
  const llm: LlmClient = {
    generateObject: (request) =>
      new Promise((_, reject) => {
        requests.push(request as GenerateObjectRequest<never>);
        request.signal?.addEventListener('abort', () => reject(request.signal!.reason));
      }),
    chatWithTools: () => Promise.reject(new Error('não usado')),
  };
  return { llm, requests };
};

describe('ConversationMemory', () => {
  it('summarizes in the background and serves the summary afterwards', async () => {
    const llm = new FakeLlmClient([{ resumo: ' Loki negou tudo. ' }]);
    const memory = new ConversationMemory(llm);
    expect(memory.lookup(loki, turns(2))).toBeNull(); // nunca espera

    await memory.prepare(loki, turns(2));
    expect(memory.lookup(loki, turns(2))).toBe('Loki negou tudo.');
    expect(llm.requests[0]).toMatchObject({ temperature: 0 });
    expect(llm.requests[0]!.messages[1]!.content).toContain(`Völva: P1?\n${loki.name}: R1.`);
  });

  it('is content-addressed: other exchanges (or another suspect) are another summary', async () => {
    const memory = new ConversationMemory(new FakeLlmClient([{ resumo: 'x' }]));
    await memory.prepare(loki, turns(2));
    expect(memory.lookup(loki, turns(3))).toBeNull();
    expect(memory.lookup({ id: ids.hodr }, turns(2))).toBeNull();
  });

  it('summarizes the same exchanges only once, even if asked twice at the same time', async () => {
    const llm = new FakeLlmClient([{ resumo: 'x' }]);
    const memory = new ConversationMemory(llm);
    await Promise.all([memory.prepare(loki, turns(2)), memory.prepare(loki, turns(2))]);
    await memory.prepare(loki, turns(2));
    expect(llm.requests).toHaveLength(1);
  });

  it('reports a failed summary and keeps working (the caller falls back to the literal history)', async () => {
    const onError = vi.fn();
    const memory = new ConversationMemory(new FakeLlmClient([]), { onError });
    await memory.prepare(loki, turns(2));
    expect(onError).toHaveBeenCalled();
    expect(memory.lookup(loki, turns(2))).toBeNull();
  });

  it('forgets the oldest summaries beyond the limit', async () => {
    const memory = new ConversationMemory(new FakeLlmClient([{ resumo: 'a' }, { resumo: 'b' }]), {
      maxEntries: 1,
    });
    await memory.prepare(loki, turns(1));
    await memory.prepare(loki, turns(2));
    expect(memory.lookup(loki, turns(1))).toBeNull();
    expect(memory.lookup(loki, turns(2))).toBe('b');
  });
});

describe('ConversationMemory.cancelPending (a pergunta nova tem prioridade)', () => {
  it('aborts the summary request, stores nothing and reports no error', async () => {
    const { llm, requests } = stuckLlm();
    const onError = vi.fn();
    const memory = new ConversationMemory(llm, { onError });
    const work = memory.prepare(loki, turns(2));

    memory.cancelPending();
    await work;
    expect(requests[0]!.signal!.aborted).toBe(true); // o pedido sai da fila do Ollama
    expect(memory.lookup(loki, turns(2))).toBeNull();
    expect(onError).not.toHaveBeenCalled(); // cancelar não é falha
  });

  it('after a cancel, the same summary can be prepared again from scratch', async () => {
    const { llm, requests } = stuckLlm();
    const memory = new ConversationMemory(llm);
    void memory.prepare(loki, turns(2));
    memory.cancelPending();
    void memory.prepare(loki, turns(2));
    expect(requests).toHaveLength(2);
    expect(requests[1]!.signal!.aborted).toBe(false);
    memory.cancelPending();
    await memory.settled();
  });
});

describe('ChainedSuspectDialogue with memory', () => {
  const speech = { emocao: 'ironia', fala: 'Nova fala.' };
  const quiet = { assunto: 'x', pistaRevelada: 'nenhuma' };
  const input = (history: ReturnType<typeof turns>): SuspectDialogueInput => ({
    caseId: mysteryCase.id,
    briefing: { title: 'T', victim: 'Baldr', summary: 'S' },
    suspect: loki,
    question: 'P-nova?',
    history,
    knownClues: mysteryCase.testimonyCluesOf(loki.id),
  });
  const speechPrompt = (llm: FakeLlmClient) =>
    llm.requests.find((r) => r.temperature > 0)!.messages[0]!.content;

  it('with the summary ready: summary + only the last 2 exchanges, literal', async () => {
    const llm = new FakeLlmClient([{ resumo: 'Loki disse R1 e R2.' }, quiet, speech]);
    const memory = new ConversationMemory(llm);
    await memory.prepare(loki, turns(4).slice(0, 2));
    await new ChainedSuspectDialogue(llm, { memory }).respond(input(turns(4)));

    const prompt = speechPrompt(llm);
    expect(prompt).toContain('Loki disse R1 e R2.');
    expect(prompt).toContain('Você: R3.');
    expect(prompt).not.toContain('Você: R1.');
  });

  it('summary not ready yet: falls back to the literal window (the player never waits)', async () => {
    const llm = new FakeLlmClient([quiet, speech, { resumo: 'depois' }]);
    await new ChainedSuspectDialogue(llm, { memory: new ConversationMemory(llm) }).respond(
      input(turns(4)),
    );
    const prompt = speechPrompt(llm);
    expect(prompt).toContain('Você: R1.');
    expect(prompt).not.toContain('resumo; é a sua memória');
  });

  it('after answering, prepares the summary the NEXT question will need', async () => {
    const llm = new FakeLlmClient([quiet, speech, { resumo: 'Loki disse R1, R2 e R3.' }]);
    const memory = new ConversationMemory(llm);
    await new ChainedSuspectDialogue(llm, { memory }).respond(input(turns(3)));
    await memory.settled();
    // Próxima pergunta: histórico = 3 + a recém-respondida = 4; as 2 últimas vão literais,
    // então o resumo pedido é o das 2 primeiras.
    expect(memory.lookup(loki, turns(2))).toBe('Loki disse R1, R2 e R3.');
  });

  it('a new question cancels the summary still in the queue', async () => {
    const stuck = stuckLlm();
    const memory = new ConversationMemory(stuck.llm);
    void memory.prepare(loki, turns(2)); // o resumo da resposta anterior, ainda rodando

    const llm = new FakeLlmClient([quiet, speech]);
    await new ChainedSuspectDialogue(llm, { memory, recentTurns: 3 }).respond(input(turns(3)));
    expect(stuck.requests[0]!.signal!.aborted).toBe(true);
  });

  it('does not summarize an exchange the player abandoned (it will not be recorded)', async () => {
    const llm = new FakeLlmClient([quiet, speech]);
    const memory = new ConversationMemory(llm);
    const prepare = vi.spyOn(memory, 'prepare');
    const signal = {
      aborted: true,
      reason: new Error('saiu'),
      throwIfAborted: () => {},
      addEventListener: () => {},
    };
    await new ChainedSuspectDialogue(llm, { memory }).respond(input(turns(3)), { signal });
    expect(prepare).not.toHaveBeenCalled();
  });

  it('rejects recentTurns below 1 (0 would silently turn memory off)', () => {
    const llm = new FakeLlmClient([]);
    expect(() => new ChainedSuspectDialogue(llm, { recentTurns: 0 })).toThrow(RangeError);
    expect(() => new ChainedSuspectDialogue(llm, { recentTurns: 1.5 })).toThrow(RangeError);
  });
});
