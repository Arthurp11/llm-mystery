import { describe, expect, it } from 'vitest';
import type {
  KnowledgeBase,
  KnowledgeQuery,
  KnowledgeSnippet,
  SuspectDialogueInput,
} from '@mystery/application';
import { buildCase, ids } from '@mystery/domain/testing';
import { AgentSuspectDialogue } from './agent-suspect-dialogue.js';
import type { ChatTurn } from './llm-client.js';
import { FakeLlmClient } from './testing/fake-llm-client.js';

const mysteryCase = buildCase();
const hodr = mysteryCase.findSuspect(ids.hodr)!;

const input = (overrides: Partial<SuspectDialogueInput> = {}): SuspectDialogueInput => ({
  caseId: mysteryCase.id,
  briefing: { title: 'A morte de Baldr', victim: 'Baldr', summary: 'Baldr caiu morto.' },
  suspect: hodr,
  question: 'E como ele foi preso?',
  history: [],
  knownClues: mysteryCase.testimonyCluesOf(hodr.id),
  ...overrides,
});

const snippet = (id: string, content = `conteúdo ${id}`): KnowledgeSnippet => ({
  id,
  title: `Doc — ${id}`,
  content,
  source: 's',
  score: 1,
});
const memory = (results: Record<string, KnowledgeSnippet[]> = {}) => {
  const queries: KnowledgeQuery[] = [];
  const kb: KnowledgeBase = {
    search: async (q) => {
      queries.push(q);
      return results[q.question] ?? [];
    },
  };
  return { kb, queries };
};

const call = (name: string, args: unknown): ChatTurn => ({
  content: '',
  toolCalls: [{ name, arguments: args }],
});
const decide = (pista: string) => call('decidir', { assunto: 'x', pistaRevelada: pista });
const speech = { emocao: 'medo', fala: 'Uma voz guiou meu braço.' };

describe('AgentSuspectDialogue (planejador com ferramentas + ator)', () => {
  it('searches with the query the MODEL wrote, then speaks with what it found', async () => {
    const { kb, queries } = memory({
      'Fenrir Gleipnir': [snippet('fenrir#1', 'A fita Gleipnir.')],
    });
    const llm = new FakeLlmClient(
      [speech],
      [call('lembrar', { assunto: 'Fenrir Gleipnir' }), decide('nenhuma')],
    );
    const reply = await new AgentSuspectDialogue(llm, { knowledge: kb }).respond(input());

    expect(queries).toEqual([
      { caseId: mysteryCase.id, suspectId: hodr.id, question: 'Fenrir Gleipnir', limit: 3 },
    ]);
    expect(llm.requests[0]!.messages[0]!.content).toContain('A fita Gleipnir.');
    expect(reply).toEqual({
      answer: 'Uma voz guiou meu braço.',
      emotion: 'medo',
      revealedClueId: null,
    });
  });

  it('reveals the clue the planner decided on', async () => {
    const llm = new FakeLlmClient([speech], [decide(ids.hodrTestimony)]);
    const reply = await new AgentSuspectDialogue(llm).respond(input());
    expect(reply.revealedClueId).toBe(ids.hodrTestimony);
  });

  it('only lets the planner pick clues this suspect knows (the rest is an error it sees)', async () => {
    const llm = new FakeLlmClient([speech], [decide(ids.lokiTestimony), decide('nenhuma')]);
    const plan = await new AgentSuspectDialogue(llm).plan(input());
    expect(plan.clue).toBeNull();
    expect(plan.steps[0]!.result).toMatch(/^ERRO/);
  });

  it('reveals NOTHING when the planner does not finish properly (safe default)', async () => {
    const answered = new FakeLlmClient([], [{ content: 'Foi Loki!', toolCalls: [] }]);
    expect((await new AgentSuspectDialogue(answered).plan(input())).clue).toBeNull();

    const looping = new FakeLlmClient(
      [],
      ['a', 'b'].map((x) => call('lembrar', { assunto: x })),
    );
    const plan = await new AgentSuspectDialogue(looping, {
      knowledge: memory().kb,
      maxSteps: 2,
    }).plan(input());
    expect(plan).toMatchObject({ clue: null, outcome: 'exhausted' });
  });

  it('does not offer `lembrar` when there is no knowledge base', async () => {
    const llm = new FakeLlmClient([], [decide('nenhuma')]);
    await new AgentSuspectDialogue(llm).plan(input());
    expect(llm.toolRequests[0]!.tools.map((t) => t.name)).toEqual(['decidir']);
    expect(llm.toolRequests[0]!.messages[0]!.content).not.toContain('lembrar');
  });

  it('with alwaysRecall, adds the fixed search (the question itself) to the agent findings', async () => {
    const { kb, queries } = memory({
      Fenrir: [snippet('a')],
      'E como ele foi preso?': [snippet('a'), snippet('b')],
    });
    const llm = new FakeLlmClient([], [call('lembrar', { assunto: 'Fenrir' }), decide('nenhuma')]);
    const plan = await new AgentSuspectDialogue(llm, { knowledge: kb, alwaysRecall: true }).plan(
      input(),
    );
    expect(queries.map((q) => q.question).sort()).toEqual(['E como ele foi preso?', 'Fenrir']);
    expect(plan.knowledge.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('a broken knowledge base means no memories, not a failed answer', async () => {
    const errors: unknown[] = [];
    const broken: KnowledgeBase = { search: () => Promise.reject(new Error('banco fora')) };
    const llm = new FakeLlmClient(
      [speech],
      [call('lembrar', { assunto: 'Fenrir' }), decide(ids.hodrTestimony)],
    );
    const dialogue = new AgentSuspectDialogue(llm, {
      knowledge: broken,
      alwaysRecall: true,
      onKnowledgeError: (e) => errors.push(e),
    });

    const plan = await dialogue.plan(input());
    expect(plan.steps[0]!.result).toMatch(/Memória indisponível/); // o modelo "vê" a falha
    expect(plan).toMatchObject({ clue: { id: ids.hodrTestimony }, knowledge: [] });
    expect(errors).toHaveLength(2); // a busca do agente e a busca fixa
  });

  it('shows the planner the recent conversation, so it can resolve "ele"', async () => {
    const history = [
      { suspectId: hodr.id, question: 'Conhece Fenrir?', answer: 'Conheço o lobo.' },
    ];
    const llm = new FakeLlmClient([], [decide('nenhuma')]);
    await new AgentSuspectDialogue(llm, { knowledge: memory().kb }).plan(input({ history }));
    expect(llm.toolRequests[0]!.messages[0]!.content).toContain('Conheço o lobo.');
  });

  it('never sends the secret to the planner (least privilege)', async () => {
    const llm = new FakeLlmClient([], [decide('nenhuma')]);
    await new AgentSuspectDialogue(llm).plan(input());
    expect(llm.toolRequests[0]!.messages.map((m) => m.content).join()).not.toContain(hodr.secret);
  });
});
