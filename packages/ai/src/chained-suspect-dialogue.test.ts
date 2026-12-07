import { describe, expect, it } from 'vitest';
import type {
  CancelSignal,
  KnowledgeBase,
  KnowledgeQuery,
  KnowledgeSnippet,
  SuspectDialogueInput,
} from '@mystery/application';
import { CaseId } from '@mystery/domain';
import { buildCase, ids } from '@mystery/domain/testing';
import { ChainedSuspectDialogue } from './chained-suspect-dialogue.js';
import { ConversationMemory } from './memory/conversation-memory.js';
import { CLASSIFIER_MAX_TOKENS, SPEECH_MAX_TOKENS } from './npc-defaults.js';
import { revealPromptV1, speechPromptV1 } from './prompts/chained/index.js';
import { FakeLlmClient } from './testing/fake-llm-client.js';

const mysteryCase = buildCase();
const hodr = mysteryCase.findSuspect(ids.hodr)!;
const clue = mysteryCase.testimonyCluesOf(hodr.id)[0]!;

const input = (overrides: Partial<SuspectDialogueInput> = {}): SuspectDialogueInput => ({
  caseId: mysteryCase.id,
  briefing: { title: 'A morte de Baldr', victim: 'Baldr', summary: 'Baldr caiu morto.' },
  suspect: hodr,
  question: 'Quem guiou sua mão?',
  history: [],
  knownClues: mysteryCase.testimonyCluesOf(hodr.id),
  ...overrides,
});

/** Respostas do "modelo" na ordem em que a cadeia pede: 1º classificar, 2º falar. */
const reveals = { assunto: 'a mão guiada', pistaRevelada: ids.hodrTestimony };
const keepsQuiet = { assunto: 'bebidas', pistaRevelada: 'nenhuma' };
const speech = { emocao: 'medo', fala: '  Uma voz guiou meu braço.  ' };

describe('ChainedSuspectDialogue', () => {
  it('step 1 classifies (temperature 0), step 2 speaks the chosen clue', async () => {
    const llm = new FakeLlmClient([reveals, speech]);
    const reply = await new ChainedSuspectDialogue(llm).respond(input());

    expect(reply).toEqual({
      answer: 'Uma voz guiou meu braço.',
      emotion: 'medo',
      revealedClueId: ids.hodrTestimony,
    });
    const [classify, speak] = llm.requests;
    expect(classify).toMatchObject({ temperature: 0, maxTokens: CLASSIFIER_MAX_TOKENS });
    expect(speak).toMatchObject({ temperature: 0.7, maxTokens: SPEECH_MAX_TOKENS });
    // A tarefa (contar a pista) vem no FIM do prompt, por causa do efeito de recência.
    const system = speak!.messages[0]!.content;
    expect(system).toContain(clue.description);
    expect(system.indexOf('SUA TAREFA')).toBeGreaterThan(system.indexOf('COMO RESPONDER'));
  });

  it('tells the model which case it is (no hardcoded victim)', async () => {
    const llm = new FakeLlmClient([reveals, speech]);
    await new ChainedSuspectDialogue(llm).respond(
      input({ briefing: { title: 'O roubo do martelo', victim: 'Thor', summary: '...' } }),
    );
    const system = llm.requests[1]!.messages[0]!.content;
    expect(system).toContain('O roubo do martelo');
    expect(system).toContain('quem matou Thor');
  });

  it('passes the cancel signal to both calls', async () => {
    const llm = new FakeLlmClient([reveals, speech]);
    const signal = { aborted: false } as CancelSignal; // só conferimos que é repassado
    await new ChainedSuspectDialogue(llm).respond(input(), { signal });
    expect(llm.requests.map((r) => r.signal)).toEqual([signal, signal]);
  });

  it('keeps the clue out of the speech prompt when nothing should be revealed', async () => {
    const llm = new FakeLlmClient([keepsQuiet, speech]);
    const reply = await new ChainedSuspectDialogue(llm).respond(
      input({ question: 'Gosta de hidromel?' }),
    );

    expect(reply.revealedClueId).toBeNull();
    expect(llm.requests[1]!.messages[0]!.content).not.toContain(clue.description);
  });

  it('never sends the secret to the model, in either step (least privilege)', async () => {
    const llm = new FakeLlmClient([reveals, speech]);
    await new ChainedSuspectDialogue(llm).respond(input());

    const everything = llm.requests.flatMap((r) => r.messages.map((m) => m.content)).join('\n');
    expect(everything).not.toContain(hodr.secret);
    expect(everything).toContain(hodr.coverStory);
  });

  it('skips the classifier when the suspect knows nothing', async () => {
    const llm = new FakeLlmClient([speech]);
    const reply = await new ChainedSuspectDialogue(llm).respond(input({ knownClues: [] }));
    expect(llm.requests).toHaveLength(1);
    expect(reply.revealedClueId).toBeNull();
  });

  it('streams only the speech, never the classification', async () => {
    const llm = new FakeLlmClient([reveals, speech]);
    const deltas: string[] = [];
    await new ChainedSuspectDialogue(llm).respond(input(), {
      onAnswerDelta: (d) => deltas.push(d),
    });

    expect(llm.requests[0]!.onPartialJson).toBeUndefined();
    // A prévia pode ter espaço sobrando no fim; o texto final (aparado) a substitui.
    expect(deltas.join('').trim()).toBe('Uma voz guiou meu braço.');
  });

  it('lists previous lines in the system prompt instead of replaying them as assistant turns', async () => {
    const history = [{ suspectId: hodr.id, question: 'Oi?', answer: 'Olá, völva.' }];
    const llm = new FakeLlmClient([keepsQuiet, speech]);
    await new ChainedSuspectDialogue(llm).respond(input({ history }));

    const messages = llm.requests[1]!.messages;
    expect(messages.map((m) => m.role)).toEqual(['system', 'user']);
    expect(messages[0]!.content).toContain('Você: Olá, völva.');
  });

  it('can run an older classifier version (to compare them)', async () => {
    const llm = new FakeLlmClient([{ pistaRevelada: null }, speech]);
    const reply = await new ChainedSuspectDialogue(llm, { reveal: revealPromptV1 }).respond(
      input(),
    );
    expect(reply.revealedClueId).toBeNull();
  });

  describe('with a knowledge base (RAG)', () => {
    const memory: KnowledgeSnippet = {
      id: 'norse/hodr#0',
      title: 'O mundo de Höðr — Como Höðr percebe Asgard',
      content: 'Reconhece cada deus pelos passos.',
      source: 'Criado para o jogo',
      score: 1,
    };
    const remembering = (found: KnowledgeSnippet[] = [memory]) => {
      const queries: KnowledgeQuery[] = [];
      const kb: KnowledgeBase = {
        search: async (q) => {
          queries.push(q);
          return found;
        },
      };
      return { kb, queries };
    };
    const speechPrompt = (llm: FakeLlmClient) => llm.requests.at(-1)!.messages[0]!.content;

    it('searches the memory of THIS suspect, for this case and question', async () => {
      const { kb, queries } = remembering();
      await new ChainedSuspectDialogue(new FakeLlmClient([reveals, speech]), {
        knowledge: kb,
        knowledgeLimit: 2,
      }).respond(input());
      expect(queries).toEqual([
        { caseId: mysteryCase.id, suspectId: hodr.id, question: 'Quem guiou sua mão?', limit: 2 },
      ]);
    });

    it('puts the memories in the speech prompt, after the fixed rules and before the task', async () => {
      const llm = new FakeLlmClient([reveals, speech]);
      await new ChainedSuspectDialogue(llm, { knowledge: remembering().kb }).respond(input());
      const system = speechPrompt(llm);
      const at = system.indexOf('- Como Höðr percebe Asgard: Reconhece cada deus pelos passos.');
      expect(at).toBeGreaterThan(system.indexOf('O QUE VOCÊ SABE'));
      // speech-v4: regras fixas primeiro (cache de prefixo), lembranças no fim, antes da tarefa.
      expect(at).toBeGreaterThan(system.indexOf('COMO RESPONDER'));
      expect(at).toBeLessThan(system.indexOf('SUA TAREFA NESTA RESPOSTA'));
      expect(system).not.toContain('Criado para o jogo'); // lembrança, não citação
    });

    it('never gives memories to the classifier (only the clue decides what is revealed)', async () => {
      const llm = new FakeLlmClient([reveals, speech]);
      await new ChainedSuspectDialogue(llm, { knowledge: remembering().kb }).respond(input());
      expect(llm.requests[0]!.messages.map((m) => m.content).join()).not.toContain(memory.content);
    });

    it('leaves the block out when nothing was found (or there is no memory)', async () => {
      const llm = new FakeLlmClient([reveals, speech, reveals, speech]);
      await new ChainedSuspectDialogue(llm, { knowledge: remembering([]).kb }).respond(input());
      expect(speechPrompt(llm)).not.toContain('O QUE VOCÊ SABE');
      await new ChainedSuspectDialogue(llm).respond(input());
      expect(speechPrompt(llm)).not.toContain('O QUE VOCÊ SABE');
    });

    it('classifies and remembers AT THE SAME TIME (latency = the slower, not the sum)', async () => {
      const events: string[] = [];
      let releaseSearch!: () => void;
      const kb: KnowledgeBase = {
        search: () =>
          new Promise((resolve) => {
            events.push('busca começou');
            releaseSearch = () => resolve([memory]);
          }),
      };
      const llm = new FakeLlmClient([reveals, speech]);
      const classify = llm.generateObject.bind(llm);
      llm.generateObject = (request) => {
        events.push(llm.requests.length === 0 ? 'classificação começou' : 'fala começou');
        if (llm.requests.length === 0) void Promise.resolve().then(() => releaseSearch());
        return classify(request);
      };
      await new ChainedSuspectDialogue(llm, { knowledge: kb }).respond(input());
      expect(events).toEqual(['classificação começou', 'busca começou', 'fala começou']);
    });

    it('an older speech version ignores the memory (to compare with and without)', async () => {
      const llm = new FakeLlmClient([reveals, speech]);
      await new ChainedSuspectDialogue(llm, {
        knowledge: remembering().kb,
        speech: speechPromptV1,
      }).respond(input());
      expect(speechPrompt(llm)).not.toContain(memory.content);
    });
  });

  describe('warmUp (aquecer o cache enquanto o jogador digita)', () => {
    const history = [
      { suspectId: hodr.id, question: 'Você estava lá?', answer: 'Estava, junto aos outros.' },
    ];
    const knowledge: KnowledgeBase = {
      search: async () => [
        { id: 'k', title: 'Doc — Asgard', content: 'Lembrança.', source: 's', score: 1 },
      ],
    };

    it('reads ahead EXACTLY the beginning that the real prompts will have', async () => {
      // O cache de prefixo só ajuda se o texto aquecido for um começo do prompt de verdade.
      const llm = new FakeLlmClient([reveals, speech]);
      const dialogue = new ChainedSuspectDialogue(llm, { knowledge });
      const { question, ...withoutQuestion } = input({ history });
      void question;

      await dialogue.warmUp(withoutQuestion);
      await dialogue.respond(input({ history }));

      const warmed = llm.prefills.map((p) => p.messages[0]!.content);
      const real = llm.requests.map((r) => r.messages[0]!.content); // [classificador, fala]
      expect(warmed).toHaveLength(2);
      warmed.forEach((prefix, i) => expect(real[i]!.startsWith(prefix)).toBe(true));
      // ...e é a parte grande: as regras e o histórico entram no aquecimento da fala.
      expect(warmed[1]).toContain('COMO RESPONDER');
      expect(warmed[1]).toContain('Estava, junto aos outros.');
      expect(warmed.join()).not.toContain('Quem guiou sua mão?');
    });

    it('does nothing when the provider has no prefix cache (no `prefill`)', async () => {
      const llm = new FakeLlmClient([]);
      const noCache = {
        generateObject: llm.generateObject.bind(llm),
        chatWithTools: llm.chatWithTools.bind(llm),
      };
      await expect(
        new ChainedSuspectDialogue(noCache).warmUp({ ...input(), history: [] }),
      ).resolves.toBeUndefined();
    });

    it('skips prompt versions that were not ordered for the cache (v1 has no warm-up)', async () => {
      const llm = new FakeLlmClient([]);
      await new ChainedSuspectDialogue(llm, {
        reveal: revealPromptV1,
        speech: speechPromptV1,
      }).warmUp({ ...input(), history: [] });
      expect(llm.prefills).toHaveLength(0);
    });
  });

  describe('warmUp: a fila do modelo é uma só', () => {
    /** Um LLM cujo `prefill` só termina quando cancelado (um aquecimento na fila). */
    const queued = () => {
      const fake = new FakeLlmClient([keepsQuiet, speech, keepsQuiet, speech]);
      const prefills: { suspect: string; signal: CancelSignal }[] = [];
      const llm = {
        generateObject: fake.generateObject.bind(fake),
        chatWithTools: fake.chatWithTools.bind(fake),
        prefill: (request: { messages: readonly { content: string }[]; signal?: CancelSignal }) =>
          new Promise<void>((_, reject) => {
            const suspect = request.messages[0]!.content.match(/Você é (\S+),|interrogando (\S+),/);
            prefills.push({
              suspect: suspect?.[1] ?? suspect?.[2] ?? '?',
              signal: request.signal!,
            });
            request.signal!.addEventListener('abort', () => reject(request.signal!.reason));
          }),
      };
      return { llm, prefills };
    };
    const loki = mysteryCase.findSuspect(ids.loki)!;
    const warmInput = (suspect = hodr) => {
      const { question, ...rest } = input({
        suspect,
        knownClues: mysteryCase.testimonyCluesOf(suspect.id),
      });
      void question;
      return rest;
    };

    it('opening another conversation cancels the previous warm-up (the player moved on)', async () => {
      const { llm, prefills } = queued();
      const dialogue = new ChainedSuspectDialogue(llm);
      const first = dialogue.warmUp(warmInput(hodr));
      void dialogue.warmUp(warmInput(loki));
      await first; // cancelado: termina sem erro
      expect(prefills[0]!.signal.aborted).toBe(true);
      expect(prefills.at(-1)!.signal.aborted).toBe(false);
    });

    it('opening the same conversation again does not queue a second warm-up', async () => {
      const { llm, prefills } = queued();
      const dialogue = new ChainedSuspectDialogue(llm);
      void dialogue.warmUp(warmInput(hodr));
      void dialogue.warmUp(warmInput(hodr));
      await Promise.resolve();
      expect(prefills).toHaveLength(1);
    });

    it('the same suspect in ANOTHER case is another conversation (Loki is in more than one)', async () => {
      const { llm, prefills } = queued();
      const dialogue = new ChainedSuspectDialogue(llm);
      void dialogue.warmUp(warmInput(hodr));
      void dialogue.warmUp({ ...warmInput(hodr), caseId: CaseId('outro-caso') });
      await Promise.resolve();
      expect(prefills.length).toBeGreaterThan(1);
      expect(prefills[0]!.signal.aborted).toBe(true);
    });

    it("a question cancels other suspects' warm-ups, but keeps its own (it is the same reading)", async () => {
      const { llm, prefills } = queued();
      const dialogue = new ChainedSuspectDialogue(llm);
      void dialogue.warmUp(warmInput(loki));
      await dialogue.respond(
        input({ suspect: loki, knownClues: mysteryCase.testimonyCluesOf(loki.id) }),
      );
      expect(prefills[0]!.signal.aborted).toBe(false);

      void dialogue.warmUp(warmInput(hodr)); // cancela o do Loki (mudou de conversa)
      await dialogue.respond(
        input({ suspect: loki, knownClues: mysteryCase.testimonyCluesOf(loki.id) }),
      );
      expect(prefills.at(-1)!.signal.aborted).toBe(true); // o do Höðr: a pergunta é para o Loki
    });

    it('does not warm the classifier for a suspect with no clues (it never runs)', async () => {
      const llm = new FakeLlmClient([]);
      await new ChainedSuspectDialogue(llm).warmUp({ ...warmInput(hodr), knownClues: [] });
      expect(llm.prefills).toHaveLength(1);
      expect(llm.prefills[0]!.messages[0]!.content).toContain('COMO RESPONDER'); // só a fala
    });

    it('with memory on, warms the same history the question will use (summary + recent turns)', async () => {
      const history = ['P1', 'P2', 'P3', 'P4'].map((q) => ({
        suspectId: hodr.id,
        question: `${q}?`,
        answer: `R${q}.`,
      }));
      const llm = new FakeLlmClient([{ resumo: 'Höðr negou tudo.' }, reveals, speech]);
      const memory = new ConversationMemory(llm);
      await memory.prepare(hodr, history.slice(0, 2)); // o resumo das 2 antigas está pronto
      const dialogue = new ChainedSuspectDialogue(llm, { memory });

      const { question, ...withoutQuestion } = input({ history });
      void question;
      await dialogue.warmUp(withoutQuestion);
      await dialogue.respond(input({ history }));

      const warmedSpeech = llm.prefills.at(-1)!.messages[0]!.content;
      // a fala é a única chamada criativa (temperatura > 0); depois dela vem o resumo da próxima
      const realSpeech = llm.requests.find((r) => r.temperature > 0)!.messages[0]!.content;
      expect(warmedSpeech).toContain('Höðr negou tudo.');
      expect(realSpeech.startsWith(warmedSpeech)).toBe(true);
    });
  });
});
