/**
 * EVAL de memória (Fase 5): janela literal x resumo, nas mesmas conversas.
 *
 *   pnpm eval:memory
 *
 * Mede, para cada configuração:
 *   - repetição: fração dos trechos de 4 palavras de cada fala que já apareceram
 *     em falas anteriores (0% = tudo novo);
 *   - aberturas repetidas: fração das falas que começam com as mesmas 2 palavras
 *     de uma fala anterior (o tique "Acho que…");
 *   - tamanho do prompt da fala (mais texto = mais tempo para o modelo ler);
 *   - tempo de resposta (sem contar o resumo, que roda fora da espera).
 *
 * Temperatura 0.7 = respostas variam entre rodadas: diferenças pequenas são ruído.
 */
import type { SuspectDialogueInput } from '@mystery/application';
import {
  ChainedSuspectDialogue,
  ConversationMemory,
  repeatedOpenings,
  repetitionRate,
  speechSchema,
  type GenerateObjectRequest,
  type LlmClient,
} from '@mystery/ai';
import { SuspectId, type Interrogation } from '@mystery/domain';
import { deathOfBaldr, FailSoftKnowledgeBase, OllamaClient } from '@mystery/infrastructure';
import type { z } from 'zod';
import { knowledgeSetup } from './knowledge-setup.js';

/** Conversas que PROVOCAM repetição: o mesmo assunto, perguntado de vários jeitos. */
const CONVERSATIONS: Record<string, string[]> = {
  loki: [
    'Onde você estava quando Baldr morreu?',
    'Quem você acha que matou Baldr?',
    'Por que todos desconfiam de você?',
    'Você odiava Baldr?',
    'O que você acha de Höðr?',
    'Você costuma enganar os deuses?',
    'Diga a verdade: foi você?',
  ],
  freya: [
    'O que você fazia quando Baldr morreu?',
    'Como está Frigg?',
    'Você confia em alguém em Asgard?',
    'Quem você acha que matou Baldr?',
    'Você desconfia de Loki?',
    'O que você sabe sobre o visco?',
    'Por que você está tão desconfiada?',
  ],
  heimdall: [
    'Você é o guardião da ponte?',
    'O que você viu hoje de manhã?',
    'Você ouviu algo estranho?',
    'Nada escapa aos seus olhos?',
    'Você confia em Loki?',
    'Você estava atento durante a brincadeira?',
    'Você tem certeza de que nunca sai do posto?',
  ],
};

const { config, db, knowledge } = knowledgeSetup();
const ollama = new OllamaClient({
  baseUrl: config.OLLAMA_BASE_URL,
  model: config.OLLAMA_MODEL,
  timeoutMs: config.LLM_TIMEOUT_MS,
});

/** DECORATOR que mede o tamanho do prompt de cada fala (o resumo não conta). */
const speechPromptSizes: number[] = [];
const llm: LlmClient = {
  generateObject<S extends z.ZodType>(request: GenerateObjectRequest<S>) {
    if ((request.schema as z.ZodType) === speechSchema) {
      speechPromptSizes.push(request.messages.reduce((n, m) => n + m.content.length, 0));
    }
    return ollama.generateObject(request);
  },
  chatWithTools: (request) => ollama.chatWithTools(request),
};
const kb = new FailSoftKnowledgeBase(knowledge);

interface Setup {
  readonly name: string;
  readonly build: () => { dialogue: ChainedSuspectDialogue; memory?: ConversationMemory };
}
const SETUPS: Setup[] = [
  {
    name: 'A. janela literal de 6 (atual)',
    build: () => ({ dialogue: new ChainedSuspectDialogue(llm, { knowledge: kb }) }),
  },
  {
    name: 'B. 2 literais + resumo',
    build: () => {
      const memory = new ConversationMemory(llm, {
        onError: (e) => console.warn('resumo falhou:', e),
      });
      return { dialogue: new ChainedSuspectDialogue(llm, { knowledge: kb, memory }), memory };
    },
  },
  {
    name: 'C. só 2 literais',
    build: () => ({
      dialogue: new ChainedSuspectDialogue(llm, { knowledge: kb, historyWindow: 2 }),
    }),
  },
];

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1);

try {
  const rows: string[] = [];
  for (const setup of SETUPS) {
    const { dialogue, memory } = setup.build();
    speechPromptSizes.length = 0;
    const rates: number[] = [];
    const openings: number[] = [];
    const times: number[] = [];
    console.log(`\n=== ${setup.name}`);
    for (const [suspectId, questions] of Object.entries(CONVERSATIONS)) {
      const suspect = deathOfBaldr.findSuspect(SuspectId(suspectId))!;
      const history: Interrogation[] = [];
      for (const question of questions) {
        const input: SuspectDialogueInput = {
          caseId: deathOfBaldr.id,
          briefing: {
            title: deathOfBaldr.title,
            victim: deathOfBaldr.victim,
            summary: deathOfBaldr.summary,
          },
          suspect,
          question,
          history: [...history],
          knownClues: deathOfBaldr.testimonyCluesOf(suspect.id),
        };
        const t0 = performance.now();
        const reply = await dialogue.respond(input);
        times.push(performance.now() - t0);
        history.push({ suspectId: suspect.id, question, answer: reply.answer });
        await memory?.settled(); // o jogador "lendo e digitando" enquanto o resumo fica pronto
      }
      const rate = repetitionRate(history.map((h) => h.answer));
      const opening = repeatedOpenings(history.map((h) => h.answer));
      rates.push(rate);
      openings.push(opening);
      console.log(
        `\n${suspect.name}: repetição ${pct(rate)} | aberturas repetidas ${pct(opening)}`,
      );
      history.forEach((h, i) => console.log(`  ${i + 1}. ${h.answer}`));
      if (memory) {
        const summary = memory.lookup(suspect, history.slice(0, -2));
        console.log(`  [resumo das trocas antigas]: ${summary ?? '(não ficou pronto)'}`);
      }
    }
    rows.push(
      `${setup.name.padEnd(32)} repetição ${pct(mean(rates)).padStart(4)} | aberturas ${pct(mean(openings)).padStart(4)} | prompt da fala ${Math.round(mean(speechPromptSizes))} caracteres | ${(mean(times) / 1000).toFixed(1)} s por resposta`,
    );
  }
  console.log(
    `\n=== Resumo (${Object.keys(CONVERSATIONS).length} conversas de 7 perguntas, modelo ${config.OLLAMA_MODEL})\n`,
  );
  rows.forEach((r) => console.log(r));
} finally {
  await db.end();
}
