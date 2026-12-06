import { describe, expect, it } from 'vitest';
import type { SuspectDialogueInput } from '@mystery/application';
import { buildCase, ids } from '@mystery/domain/testing';
import { LlmError } from './llm-client.js';
import { LlmSuspectDialogue } from './llm-suspect-dialogue.js';
import { suspectPromptV1 } from './prompts/index.js';
import { suspectReplySchema } from './suspect-reply.js';
import { FakeLlmClient } from './testing/fake-llm-client.js';

const mysteryCase = buildCase();
const hodr = mysteryCase.findSuspect(ids.hodr)!;

const input = (overrides: Partial<SuspectDialogueInput> = {}): SuspectDialogueInput => ({
  caseId: mysteryCase.id,
  briefing: { title: 'A morte de Baldr', victim: 'Baldr', summary: 'Baldr caiu morto.' },
  suspect: hodr,
  question: 'Quem guiou sua mão?',
  history: [],
  knownClues: mysteryCase.testimonyCluesOf(hodr.id),
  ...overrides,
});

describe('LlmSuspectDialogue', () => {
  it('translates the structured reply into the game language', async () => {
    const llm = new FakeLlmClient([
      {
        fala: '  Uma voz... guiou meu braço.  ',
        emocao: 'medo',
        pistaRevelada: 'guided-hand',
      },
    ]);
    const reply = await new LlmSuspectDialogue(llm).respond(input());
    expect(reply).toEqual({
      answer: 'Uma voz... guiou meu braço.',
      emotion: 'medo',
      revealedClueId: ids.hodrTestimony,
    });
  });

  it('streams only the speech, piece by piece, while the JSON is generated', async () => {
    const llm = new FakeLlmClient([
      // Ordem real da v2: a pista vem antes da fala, e o streaming ainda acha a fala.
      { pistaRevelada: 'guided-hand', emocao: 'medo', fala: 'Uma voz guiou meu braço.' },
    ]);
    const deltas: string[] = [];
    const reply = await new LlmSuspectDialogue(llm).respond(input(), {
      onAnswerDelta: (d) => deltas.push(d),
    });
    expect(deltas.length).toBeGreaterThan(1); // chegou aos poucos
    expect(deltas.join('')).toBe('Uma voz guiou meu braço.'); // sem pedaços do JSON (emocao etc.)
    expect(reply.answer).toBe('Uma voz guiou meu braço.');
  });

  it('does not ask the LLM to stream when nobody listens', async () => {
    const llm = new FakeLlmClient([{ fala: 'Oi.', emocao: 'calma', pistaRevelada: null }]);
    await new LlmSuspectDialogue(llm).respond(input());
    expect(llm.requests[0]!.onPartialJson).toBeUndefined();
  });

  it('sends personality, secret, known clues and the case to the system prompt', async () => {
    const llm = new FakeLlmClient([{ fala: 'Oi.', emocao: 'calma', pistaRevelada: null }]);
    await new LlmSuspectDialogue(llm, { temperature: 0.3 }).respond(input());

    const [request] = llm.requests;
    const system = request!.messages[0]!;
    expect(system.role).toBe('system');
    expect(system.content).toContain(hodr.personality);
    expect(system.content).toContain(hodr.secret);
    expect(system.content).toContain(`[${ids.hodrTestimony}]`);
    expect(system.content).toContain('Baldr caiu morto.');
    expect(request!.messages.at(-1)).toEqual({ role: 'user', content: 'Quem guiou sua mão?' });
    expect(request!.temperature).toBe(0.3);
  });

  it('uses the latest prompt by default and lets you pick an older version', async () => {
    const reply = { fala: 'Oi.', emocao: 'calma', pistaRevelada: null };
    const llm = new FakeLlmClient([reply, reply]);
    await new LlmSuspectDialogue(llm).respond(input());
    await new LlmSuspectDialogue(llm, { prompt: suspectPromptV1 }).respond(input());
    const [v2, v1] = llm.requests.map((r) => r.messages[0]!.content);
    expect(v2).toContain('Primeiro decida "pistaRevelada"');
    expect(v1).not.toContain('Primeiro decida');
  });

  it('asks for the clue BEFORE the speech (fields are generated in schema order)', () => {
    const schema = suspectReplySchema(['guided-hand']);
    expect(Object.keys(schema.shape)).toEqual(['pistaRevelada', 'emocao', 'fala']);
  });

  it('keeps only the last N exchanges of history (context window)', async () => {
    const history = Array.from({ length: 10 }, (_, i) => ({
      suspectId: hodr.id,
      question: `pergunta ${i}`,
      answer: `resposta ${i}`,
    }));
    const llm = new FakeLlmClient([{ fala: 'Hm.', emocao: 'tristeza', pistaRevelada: null }]);
    await new LlmSuspectDialogue(llm, { historyWindow: 2 }).respond(input({ history }));

    const contents = llm.requests[0]!.messages.slice(1).map((m) => m.content);
    expect(contents).toEqual([
      'pergunta 8',
      'resposta 8',
      'pergunta 9',
      'resposta 9',
      'Quem guiou sua mão?',
    ]);
  });

  it('only lets the model pick clues this suspect knows (schema built per question)', async () => {
    // Loki's clue is not among Höðr's: the schema rejects it, like Ollama's grammar would.
    const llm = new FakeLlmClient([
      { fala: 'Foi Loki!', emocao: 'nervosismo', pistaRevelada: 'loki-alibi' },
    ]);
    await expect(new LlmSuspectDialogue(llm).respond(input())).rejects.toBeInstanceOf(LlmError);
  });

  it('forces pistaRevelada to null when the suspect knows nothing', async () => {
    const llm = new FakeLlmClient([{ fala: 'Nada sei.', emocao: 'calma', pistaRevelada: null }]);
    const reply = await new LlmSuspectDialogue(llm).respond(input({ knownClues: [] }));
    expect(reply.revealedClueId).toBeNull();
    expect(llm.requests[0]!.messages[0]!.content).toContain('"pistaRevelada" é sempre null');
  });
});
