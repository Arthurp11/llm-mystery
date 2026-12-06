import { describe, expect, it } from 'vitest';
import type { SuspectDialogue } from '@mystery/application';
import {
  InterrogateStreamEventSchema,
  StartInvestigationResponseSchema,
  type InterrogateStreamEvent,
} from '@mystery/contracts';
import { buildApp } from '../app.js';
import { createContainerWith } from '../container.js';

/** Um diálogo que "fala" em pedaços, como o LLM faria (e pode falhar no meio). */
const streamingDialogue = (pieces: string[], failAfter = Infinity): SuspectDialogue => ({
  async respond(_input, options) {
    pieces.forEach((piece, i) => {
      if (i >= failAfter) throw new Error('o modelo caiu');
      options?.onAnswerDelta?.(piece);
    });
    return { answer: pieces.join(''), revealedClueId: null, emotion: 'nervoso' };
  },
});

/** Lê o corpo SSE: blocos separados por linha em branco, cada um "data: <json>". */
function parseSse(body: string): InterrogateStreamEvent[] {
  return body
    .split('\n\n')
    .filter(Boolean)
    .map((block) => InterrogateStreamEventSchema.parse(JSON.parse(block.replace(/^data: /, ''))));
}

async function setup(dialogue?: SuspectDialogue) {
  const app = buildApp(dialogue ? createContainerWith(dialogue) : undefined);
  const started = await app.inject({
    method: 'POST',
    url: '/api/investigations',
    payload: { caseId: 'death-of-baldr' },
  });
  const { investigationId } = StartInvestigationResponseSchema.parse(started.json());
  const ask = (suspectId: string, question: string) =>
    app.inject({
      method: 'POST',
      url: `/api/investigations/${investigationId}/interrogations/stream`,
      payload: { suspectId, question },
    });
  return { ask };
}

describe('POST /interrogations/stream (SSE)', () => {
  it('sends the speech in pieces, then the final result', async () => {
    const { ask } = await setup(streamingDialogue(['Eu ', 'estava ', 'na ponte.']));
    const res = await ask('heimdall', 'Onde você estava?');

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    expect(parseSse(res.body)).toEqual([
      { type: 'delta', text: 'Eu ' },
      { type: 'delta', text: 'estava ' },
      { type: 'delta', text: 'na ponte.' },
      {
        type: 'done',
        result: {
          answer: 'Eu estava na ponte.',
          emotion: 'nervoso',
          newClue: null,
          remainingQuestions: 14,
        },
      },
    ]);
  });

  it('works with a dialogue that does not stream (only the final event)', async () => {
    const { ask } = await setup(); // roteiro fixo
    const events = parseSse((await ask('hodr', 'Foi você que lançou o dardo?')).body);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'done', result: { newClue: { id: 'guided-hand' } } });
  });

  it('answers errors found BEFORE speaking with a normal HTTP status', async () => {
    const { ask } = await setup(streamingDialogue(['Oi.']));
    await ask('loki', 'Foi você?');
    const res = await ask('loki', 'Foi você?');
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'REPEATED_QUESTION' });
  });

  it('turns a failure in the MIDDLE of the stream into an error event', async () => {
    const { ask } = await setup(streamingDialogue(['Eu ', 'vi...'], 1));
    expect(parseSse((await ask('freya', 'O que viu?')).body)).toEqual([
      { type: 'delta', text: 'Eu ' },
      { type: 'error', error: 'SERVER_ERROR' },
    ]);
  });
});
