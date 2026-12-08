import { describe, expect, it } from 'vitest';
import {
  AccuseResponseSchema,
  ExamineResponseSchema,
  InterrogateResponseSchema,
  StartInvestigationResponseSchema,
} from '@mystery/contracts';
import { ALL_CASES, ALL_CONTENT } from '@mystery/infrastructure';
import { buildApp } from '../app.js';

/**
 * Testes END-TO-END da API: HTTP → rota → caso de uso → domínio → adapters (memória + roteiro).
 * Cada resposta é validada pelo MESMO contrato que o jogo usa.
 */
async function startGame(caseId = 'death-of-baldr') {
  const app = buildApp();
  const res = await app.inject({
    method: 'POST',
    url: '/api/investigations',
    payload: { caseId },
  });
  expect(res.statusCode).toBe(201);
  const game = StartInvestigationResponseSchema.parse(res.json());

  const post = (path: string, payload: object) =>
    app.inject({
      method: 'POST',
      url: `/api/investigations/${game.investigationId}/${path}`,
      payload,
    });

  return {
    game,
    post,
    examine: (clueId: string) => post('examinations', { clueId }),
    interrogate: (suspectId: string, question: string) =>
      post('interrogations', { suspectId, question }),
    accuse: (suspectId: string, reasoning: string) => post('accusation', { suspectId, reasoning }),
  };
}

describe('Investigations API', () => {
  it('starts the Baldr case exposing only public data', async () => {
    const { game } = await startGame();

    expect(game.themeId).toBe('norse');
    expect(game.maxQuestions).toBe(15);
    expect(game.suspects.map((s) => s.id)).toEqual(['loki', 'hodr', 'heimdall', 'freya', 'tyr']);
    expect(JSON.stringify(game)).not.toMatch(/secret|culprit|Disfarçado/);
  });

  it('draws one of the registered cases when the game does not ask for one', async () => {
    const res = await buildApp().inject({
      method: 'POST',
      url: '/api/investigations',
      payload: { avoidCaseId: 'death-of-baldr' },
    });
    expect(res.statusCode).toBe(201);
    const game = StartInvestigationResponseSchema.parse(res.json());
    expect(ALL_CASES.map((c) => c.id)).toContain(game.caseId);
    // Com mais de um caso, o último jogado nunca se repete.
    if (ALL_CASES.length > 1) expect(game.caseId).not.toBe('death-of-baldr');
  });

  it('plays a full game: examine, interrogate, fall for the trap and lose', async () => {
    const { examine, interrogate, accuse } = await startGame();

    const dart = ExamineResponseSchema.parse((await examine('mistletoe-dart')).json());
    expect(dart).toMatchObject({ isNew: true, clue: { title: 'Dardo de visco' } });

    const res = await interrogate('hodr', 'Foi você que lançou o dardo?');
    const hodr = InterrogateResponseSchema.parse(res.json());
    expect(hodr.newClue?.id).toBe('guided-hand');
    expect(hodr.remainingQuestions).toBe(14);

    const verdict = AccuseResponseSchema.parse(
      (await accuse('hodr', 'Ele mesmo admitiu que lançou o dardo.')).json(),
    );
    expect(verdict).toEqual({
      correct: false,
      status: 'failed',
      culprit: { id: 'loki', name: 'Loki', role: expect.any(String) },
      evaluation: null, // nos testes não há juiz (sem LLM)
    });
  });

  it('plays a full game and solves it', async () => {
    const { examine, interrogate, accuse } = await startGame();

    await examine('red-hair');
    await interrogate('freya', 'O que você sabe sobre o juramento de Frigg?');

    const res = await accuse(
      'loki',
      'Cabelo ruivo no bosque do visco e a velha desconhecida com Frigg.',
    );
    expect(AccuseResponseSchema.parse(res.json())).toMatchObject({
      correct: true,
      status: 'solved',
    });
  });

  describe.each(ALL_CONTENT.map((c) => [c.mysteryCase.title, c] as const))(
    'caso "%s" com o roteiro (sem IA)',
    (_title, { mysteryCase, script }) => {
      it('can be solved end to end: every clue comes out and the culprit is caught', async () => {
        const { game, examine, interrogate, accuse } = await startGame(mysteryCase.id);
        expect(game.examinables.map((e) => e.id).sort()).toEqual(
          mysteryCase.clues
            .filter((c) => c.source.kind === 'scene')
            .map((c) => String(c.id))
            .sort(),
        );

        for (const { id } of game.examinables) {
          expect(ExamineResponseSchema.parse((await examine(id)).json()).isNew, id).toBe(true);
        }
        for (const clue of mysteryCase.clues) {
          if (clue.source.kind !== 'testimony') continue;
          const suspectId = clue.source.suspectId;
          const [keyword] = script[suspectId]!.reveals.find((r) => r.clueId === clue.id)!.keywords;
          const res = await interrogate(suspectId, `Me conte sobre ${keyword}, por favor.`);
          expect(InterrogateResponseSchema.parse(res.json()).newClue?.id, clue.id).toBe(clue.id);
        }

        const verdict = await accuse(mysteryCase.culprit.id, 'As pistas apontam para essa pessoa.');
        expect(AccuseResponseSchema.parse(verdict.json())).toMatchObject({
          correct: true,
          status: 'solved',
        });
      });
    },
  );

  it('prepares an interrogation (warm-up) without spending a question', async () => {
    const { post, interrogate } = await startGame();
    const res = await post('interrogations/prepare', { suspectId: 'loki' });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');

    const asked = InterrogateResponseSchema.parse(
      (await interrogate('loki', 'Onde você estava?')).json(),
    );
    const { game } = await startGame();
    expect(asked.remainingQuestions).toBe(game.maxQuestions - 1);
  });

  it('422 when preparing to talk to someone who is not a suspect', async () => {
    const { post } = await startGame();
    const res = await post('interrogations/prepare', { suspectId: 'odin' });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toEqual({ error: 'UNKNOWN_SUSPECT' });
  });

  describe('errors (Result → HTTP status)', () => {
    it('400 for a body that breaks the contract', async () => {
      const { post } = await startGame();
      const res = await post('interrogations', { suspectId: 'Loki Com Espaço', question: 'Oi' });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'INVALID_REQUEST' });
    });

    it('404 for an unknown investigation', async () => {
      const app = buildApp();
      const res = await app.inject({
        method: 'POST',
        url: '/api/investigations/nao-existe/examinations',
        payload: { clueId: 'red-hair' },
      });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: 'INVESTIGATION_NOT_FOUND' });
    });

    it('404 (not 500) for a malformed investigation id', async () => {
      const app = buildApp();
      const res = await app.inject({
        method: 'POST',
        url: '/api/investigations/%20/examinations',
        payload: { clueId: 'red-hair' },
      });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: 'INVESTIGATION_NOT_FOUND' });
    });

    it('400 for an invalid case to avoid', async () => {
      const res = await buildApp().inject({
        method: 'POST',
        url: '/api/investigations',
        payload: { avoidCaseId: 'Não É Slug' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('404 for an unknown case', async () => {
      const app = buildApp();
      const res = await app.inject({
        method: 'POST',
        url: '/api/investigations',
        payload: { caseId: 'nao-existe' },
      });
      expect(res.statusCode).toBe(404);
    });

    it('409 when accusing without enough clues', async () => {
      const { accuse } = await startGame();
      const res = await accuse('loki', 'Intuição.');
      expect(res.statusCode).toBe(409);
      expect(res.json()).toEqual({ error: 'NOT_ENOUGH_CLUES' });
    });

    it('409 for a repeated question', async () => {
      const { interrogate } = await startGame();
      await interrogate('loki', 'Onde você estava?');
      const res = await interrogate('loki', 'onde voce estava');
      // "voce" sem acento é OUTRA palavra para a regra (acentos são mantidos)
      expect(res.statusCode).toBe(200);
      const repeated = await interrogate('loki', 'ONDE VOCÊ ESTAVA!');
      expect(repeated.statusCode).toBe(409);
      expect(repeated.json()).toEqual({ error: 'REPEATED_QUESTION' });
    });

    it('422 for an empty question', async () => {
      const { interrogate } = await startGame();
      const res = await interrogate('loki', '???');
      expect(res.statusCode).toBe(422);
      expect(res.json()).toEqual({ error: 'EMPTY_QUESTION' });
    });
  });
});
