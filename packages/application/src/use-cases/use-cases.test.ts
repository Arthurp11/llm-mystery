import { describe, expect, it } from 'vitest';
import { CaseId, ClueId, INVESTIGATION_RULES, InvestigationId, SuspectId } from '@mystery/domain';
import { buildCase, ids } from '@mystery/domain/testing';
import type { AccusationJudgeInput, AccusationVerdict } from '../ports/accusation-judge.js';
import type { CancelSignal } from '../ports/cancel-signal.js';
import {
  FakeCaseRepository,
  FakeInvestigationRepository,
  FixedRandom,
  ScriptedDialogue,
  SequentialIds,
} from '../testing/fakes.js';
import { ExamineClue } from './examine-clue.js';
import { InterrogateSuspect } from './interrogate-suspect.js';
import { MakeAccusation } from './make-accusation.js';
import { PrepareInterrogation } from './prepare-interrogation.js';
import { StartInvestigation } from './start-investigation.js';

/** Monta tudo como a API faria (um mini "composition root" de teste). */
function setup() {
  const cases = new FakeCaseRepository([buildCase()]);
  const investigations = new FakeInvestigationRepository();
  const dialogue = new ScriptedDialogue();
  return {
    investigations,
    dialogue,
    start: new StartInvestigation({
      cases,
      investigations,
      ids: new SequentialIds(),
      random: new FixedRandom([0]),
    }),
    interrogate: new InterrogateSuspect({ cases, investigations, dialogue }),
    examine: new ExamineClue({ cases, investigations }),
    accuse: new MakeAccusation({ cases, investigations }),
    prepare: new PrepareInterrogation({ cases, investigations, dialogue }),
    cases,
  };
}

async function started() {
  const app = setup();
  const result = await app.start.execute({ caseId: ids.case });
  if (!result.ok) throw new Error('setup falhou');
  return { ...app, investigationId: InvestigationId(result.value.investigationId) };
}

describe('StartInvestigation', () => {
  it('creates and saves a new investigation, exposing only public data', async () => {
    const { start, investigations } = setup();
    const result = await start.execute({ caseId: ids.case });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.investigationId).toBe('inv-1');
    expect(result.value.caseId).toBe(ids.case);
    expect(result.value.maxQuestions).toBe(INVESTIGATION_RULES.maxInterrogations);
    expect(result.value.examinables.map((e) => e.id)).toEqual([ids.sceneClue, ids.otherSceneClue]);
    expect(investigations.saved.has('inv-1')).toBe(true);

    // Segurança: nada de segredos ou culpado na saída.
    const json = JSON.stringify(result.value);
    expect(json).not.toContain('segredo');
    expect(json).not.toContain('culprit');
  });

  it('fails for an unknown case', async () => {
    const { start } = setup();
    expect(await start.execute({ caseId: CaseId('nao-existe') })).toEqual({
      ok: false,
      error: 'CASE_NOT_FOUND',
    });
  });

  describe('sorteio (sem caseId)', () => {
    const [a, b, c] = ['caso-a', 'caso-b', 'caso-c'].map((id) => buildCase({ id: CaseId(id) }));
    const draw = (cases: ReturnType<typeof buildCase>[], random: number[]) =>
      new StartInvestigation({
        cases: new FakeCaseRepository(cases),
        investigations: new FakeInvestigationRepository(),
        ids: new SequentialIds(),
        random: new FixedRandom(random),
      });
    const caseOf = async (result: ReturnType<StartInvestigation['execute']>) => {
      const r = await result;
      return r.ok ? r.value.caseId : r.error;
    };

    it('uses the random number to pick among all cases', async () => {
      expect(await caseOf(draw([a!, b!, c!], [0]).execute())).toBe('caso-a');
      expect(await caseOf(draw([a!, b!, c!], [0.5]).execute())).toBe('caso-b');
      expect(await caseOf(draw([a!, b!, c!], [0.99]).execute())).toBe('caso-c');
    });

    it('never repeats the case to avoid, when there is another one', async () => {
      for (const n of [0, 0.4, 0.6, 0.99]) {
        const picked = await caseOf(draw([a!, b!, c!], [n]).execute({ avoidCaseId: a!.id }));
        expect(picked).not.toBe('caso-a');
      }
    });

    it('plays the only case even if it was the last one', async () => {
      expect(await caseOf(draw([a!], [0.7]).execute({ avoidCaseId: a!.id }))).toBe('caso-a');
    });

    it('ignores an unknown case to avoid', async () => {
      const picked = await caseOf(draw([a!, b!], [0]).execute({ avoidCaseId: CaseId('sumiu') }));
      expect(picked).toBe('caso-a');
    });

    it('stays inside the list even if the random source returns 1', async () => {
      expect(await caseOf(draw([a!, b!], [1]).execute())).toBe('caso-b');
    });

    it('fails when there is no case to play', async () => {
      expect(await caseOf(draw([], [0]).execute())).toBe('CASE_NOT_FOUND');
    });

    it('ignores the case to avoid when a case is asked for', async () => {
      const picked = await caseOf(
        draw([a!, b!], [0]).execute({ caseId: a!.id, avoidCaseId: a!.id }),
      );
      expect(picked).toBe('caso-a');
    });
  });
});

describe('InterrogateSuspect', () => {
  it('asks the dialogue port with the suspect, history and known clues, then saves', async () => {
    const { interrogate, dialogue, investigationId } = await started();

    await interrogate.execute({ investigationId, suspectId: ids.loki, question: 'Primeira?' });
    const result = await interrogate.execute({
      investigationId,
      suspectId: ids.loki,
      question: '  Segunda?  ',
    });

    expect(result).toEqual({
      ok: true,
      value: {
        answer: 'Não sei de nada.',
        emotion: null,
        newClue: null,
        remainingQuestions: INVESTIGATION_RULES.maxInterrogations - 2,
      },
    });
    const lastCall = dialogue.calls.at(-1)!;
    expect(lastCall.suspect.id).toBe(ids.loki);
    expect(lastCall.question).toBe('Segunda?');
    expect(lastCall.history.map((h) => h.question)).toEqual(['Primeira?']);
    expect(lastCall.knownClues.map((c) => c.id)).toEqual([ids.lokiTestimony]);
    // O LLM precisa do contexto do caso para responder em personagem.
    expect(lastCall.briefing).toEqual({
      title: 'Caso de teste',
      victim: 'Baldr',
      summary: 'Resumo',
    });
  });

  it('streams the answer pieces to the caller while the suspect speaks', async () => {
    const { interrogate, dialogue, investigationId } = await started();
    dialogue.reply = { answer: 'Eu estava pescando.', revealedClueId: null };
    const deltas: string[] = [];
    await interrogate.execute({
      investigationId,
      suspectId: ids.loki,
      question: 'Onde estava?',
      onAnswerDelta: (d) => deltas.push(d),
    });
    expect(deltas).toEqual(['Eu ', 'estava ', 'pescando.']);
  });

  it('does not spend the question when the caller gives up mid-answer', async () => {
    const { interrogate, investigationId } = await started();
    const gaveUp: CancelSignal = {
      aborted: true,
      reason: new Error('jogador saiu'),
      throwIfAborted() {
        throw this.reason;
      },
      addEventListener: () => {},
    };
    await expect(
      interrogate.execute({
        investigationId,
        suspectId: ids.loki,
        question: 'Onde estava?',
        signal: gaveUp,
      }),
    ).rejects.toThrow('jogador saiu');

    // Nada foi registrado: a mesma pergunta ainda vale (não é REPEATED_QUESTION).
    const again = await interrogate.execute({
      investigationId,
      suspectId: ids.loki,
      question: 'Onde estava?',
    });
    expect(again.ok).toBe(true);
  });

  it('passes the emotion along when the dialogue provides one', async () => {
    const { interrogate, dialogue, investigationId } = await started();
    dialogue.reply = { answer: 'Hmpf.', revealedClueId: null, emotion: 'raiva' };
    const result = await interrogate.execute({
      investigationId,
      suspectId: ids.loki,
      question: 'E aí?',
    });
    expect(result.ok && result.value.emotion).toBe('raiva');
  });

  it('returns the clue revealed by the suspect', async () => {
    const { interrogate, dialogue, investigationId } = await started();
    dialogue.reply = { answer: 'Eu estava pescando...', revealedClueId: ids.lokiTestimony };

    const result = await interrogate.execute({
      investigationId,
      suspectId: ids.loki,
      question: 'Álibi?',
    });
    expect(result.ok && result.value.newClue?.id).toBe(ids.lokiTestimony);
  });

  it('does NOT call the dialogue (nem gasta IA) when the question is invalid', async () => {
    const { interrogate, dialogue, investigationId } = await started();

    const result = await interrogate.execute({
      investigationId,
      suspectId: SuspectId('odin'),
      question: 'Oi?',
    });

    expect(result).toEqual({ ok: false, error: 'UNKNOWN_SUSPECT' });
    expect(dialogue.calls).toHaveLength(0);
  });

  it('does NOT call the dialogue for a repeated question', async () => {
    const { interrogate, dialogue, investigationId } = await started();
    await interrogate.execute({ investigationId, suspectId: ids.loki, question: 'Onde estava?' });

    const repeated = await interrogate.execute({
      investigationId,
      suspectId: ids.loki,
      question: 'onde estava',
    });

    expect(repeated).toEqual({ ok: false, error: 'REPEATED_QUESTION' });
    expect(dialogue.calls).toHaveLength(1);
  });

  it('handles a double-click: two simultaneous requests, only one is recorded', async () => {
    const { interrogate, investigations, investigationId } = await started();
    const request = { investigationId, suspectId: ids.loki, question: 'Onde estava?' };

    // Promise.all dispara as duas "ao mesmo tempo": ambas carregam a mesma versão.
    const [first, second] = await Promise.all([
      interrogate.execute(request),
      interrogate.execute(request),
    ]);

    expect(first.ok).toBe(true);
    expect(second).toEqual({ ok: false, error: 'CONFLICT' });
    // Só UMA pergunta foi gasta: nada foi sobrescrito.
    const saved = investigations.saved.get(investigationId)!;
    expect(saved.interrogations).toHaveLength(1);
  });

  it('fails for an unknown investigation', async () => {
    const { interrogate } = await started();
    const result = await interrogate.execute({
      investigationId: InvestigationId('nao-existe'),
      suspectId: ids.loki,
      question: 'Oi?',
    });
    expect(result).toEqual({ ok: false, error: 'INVESTIGATION_NOT_FOUND' });
  });
});

describe('ExamineClue', () => {
  it('discovers a scene clue and only saves when something changed', async () => {
    const { examine, investigations, investigationId } = await started();
    const savesAfterStart = investigations.saveCount;

    const first = await examine.execute({ investigationId, clueId: ids.sceneClue });
    const second = await examine.execute({ investigationId, clueId: ids.sceneClue });

    expect(first.ok && first.value.isNew).toBe(true);
    expect(second.ok && second.value.isNew).toBe(false);
    expect(investigations.saveCount).toBe(savesAfterStart + 1);
  });

  it('propagates domain errors', async () => {
    const { examine, investigationId } = await started();
    expect(await examine.execute({ investigationId, clueId: ClueId('nao-existe') })).toEqual({
      ok: false,
      error: 'UNKNOWN_CLUE',
    });
  });
});

describe('MakeAccusation', () => {
  async function readyToAccuse() {
    const app = await started();
    await app.examine.execute({ investigationId: app.investigationId, clueId: ids.sceneClue });
    await app.examine.execute({ investigationId: app.investigationId, clueId: ids.otherSceneClue });
    return app;
  }

  it('solves the case and reveals the culprit', async () => {
    const { accuse, investigationId } = await readyToAccuse();
    const result = await accuse.execute({
      investigationId,
      suspectId: ids.loki,
      reasoning: 'Cabelo ruivo.',
    });

    expect(result).toEqual({
      ok: true,
      value: {
        correct: true,
        status: 'solved',
        culprit: { id: 'loki', name: 'LOKI', role: 'deus' },
        evaluation: null, // sem juiz configurado
      },
    });
  });

  it('asks the judge to grade the reasoning, with the answer key and only the discovered clues', async () => {
    const app = await readyToAccuse();
    const inputs: AccusationJudgeInput[] = [];
    const verdict: AccusationVerdict = {
      evidence: { score: 2, why: 'cita as duas pistas' },
      motiveAndMeans: { score: 1, why: 'sem motivo' },
      logic: { score: 2, why: 'coerente' },
      total: 5,
      feedback: 'Bom trabalho.',
    };
    const accuse = new MakeAccusation({
      cases: app.cases,
      investigations: app.investigations,
      judge: { judge: async (input) => (inputs.push(input), verdict) },
    });

    const result = await accuse.execute({
      investigationId: app.investigationId,
      suspectId: ids.hodr,
      reasoning: 'Ele jogou o dardo.',
    });

    expect(result.ok && result.value.evaluation).toEqual(verdict);
    expect(inputs[0]?.accused.id).toBe(ids.hodr);
    expect(inputs[0]?.culprit.id).toBe(ids.loki); // o gabarito vai para o juiz
    expect(inputs[0]?.discoveredClues.map((c) => c.id).sort()).toEqual(
      [ids.sceneClue, ids.otherSceneClue].sort(),
    );
  });

  it('a failing judge does not change the verdict: no grade, same result', async () => {
    const app = await readyToAccuse();
    const errors: unknown[] = [];
    const accuse = new MakeAccusation({
      cases: app.cases,
      investigations: app.investigations,
      judge: {
        judge: async () => {
          throw new Error('LLM fora do ar');
        },
      },
      onJudgeError: (e) => errors.push(e),
    });

    const result = await accuse.execute({
      investigationId: app.investigationId,
      suspectId: ids.loki,
      reasoning: 'Cabelo ruivo.',
    });

    expect(result).toMatchObject({ ok: true, value: { correct: true, evaluation: null } });
    expect(errors).toHaveLength(1);
  });

  it('persists the failure: a wrong accusation ends the game', async () => {
    const { accuse, interrogate, investigationId } = await readyToAccuse();
    await accuse.execute({ investigationId, suspectId: ids.hodr, reasoning: 'Ele jogou o dardo.' });

    // Carregado de novo do repositório: o estado "failed" foi salvo.
    const after = await interrogate.execute({
      investigationId,
      suspectId: ids.loki,
      question: 'E agora?',
    });
    expect(after).toEqual({ ok: false, error: 'INVESTIGATION_CLOSED' });
  });

  it('requires enough clues', async () => {
    const { accuse, investigationId } = await started();
    expect(
      await accuse.execute({ investigationId, suspectId: ids.loki, reasoning: 'Intuição.' }),
    ).toEqual({
      ok: false,
      error: 'NOT_ENOUGH_CLUES',
    });
  });
});

describe('PrepareInterrogation (aquecer enquanto o jogador digita)', () => {
  it('hands the dialogue the same context a question would have, minus the question', async () => {
    const { prepare, interrogate, dialogue, investigationId } = await started();
    await interrogate.execute({ investigationId, suspectId: ids.loki, question: 'Onde estava?' });

    const result = await prepare.execute({ investigationId, suspectId: ids.loki });
    expect(result).toEqual({ ok: true, value: undefined });
    expect(dialogue.warmUps).toHaveLength(1);
    const { question, ...asked } = dialogue.calls[0]!;
    void question;
    expect(dialogue.warmUps[0]).toEqual({
      ...asked,
      history: [{ suspectId: ids.loki, question: 'Onde estava?', answer: 'Não sei de nada.' }],
    });
  });

  it('changes nothing in the game: no question spent, nothing saved', async () => {
    const { prepare, investigations, investigationId } = await started();
    const before = JSON.stringify(investigations.saved.get(investigationId));
    await prepare.execute({ investigationId, suspectId: ids.loki });
    expect(JSON.stringify(investigations.saved.get(investigationId))).toBe(before);
  });

  it('rejects an unknown suspect or investigation', async () => {
    const { prepare, investigationId } = await started();
    expect(await prepare.execute({ investigationId, suspectId: SuspectId('odin') })).toEqual({
      ok: false,
      error: 'UNKNOWN_SUSPECT',
    });
    expect(
      await prepare.execute({ investigationId: InvestigationId('x'), suspectId: ids.loki }),
    ).toEqual({ ok: false, error: 'INVESTIGATION_NOT_FOUND' });
  });

  it('is fine with a dialogue that cannot warm up (the scripted one)', async () => {
    const { cases, investigations, investigationId } = await started();
    const noWarmUp = { respond: async () => ({ answer: 'x', revealedClueId: null }) };
    const prepare = new PrepareInterrogation({ cases, investigations, dialogue: noWarmUp });
    expect(await prepare.execute({ investigationId, suspectId: ids.loki })).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it('does not warm up when the game is over', async () => {
    const { accuse, examine, prepare, dialogue, investigationId } = await started();
    await examine.execute({ investigationId, clueId: ids.sceneClue });
    await examine.execute({ investigationId, clueId: ids.otherSceneClue });
    await accuse.execute({ investigationId, suspectId: ids.hodr, reasoning: 'Ele jogou o dardo.' });
    await prepare.execute({ investigationId, suspectId: ids.loki });
    expect(dialogue.warmUps).toHaveLength(0);
  });
});
