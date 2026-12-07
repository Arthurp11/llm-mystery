/**
 * Conversa com um suspeito direto do terminal, usando o LLM de verdade (sem o jogo).
 * Útil para sentir o efeito do prompt, da temperatura e do modelo.
 *
 *   pnpm --filter @mystery/api ask heimdall "Onde você estava quando Baldr morreu?"
 *
 * Várias perguntas = uma CONVERSA, com histórico (como no jogo). Serve para
 * reproduzir problemas que só aparecem depois de algumas trocas (ex.: repetição):
 *   pnpm --filter @mystery/api ask loki "Sabe onde encontro visco?" "O que você sabe?"
 *   TEMPERATURE=0 pnpm --filter @mystery/api ask loki "Foi você?"
 *   PROMPT=suspect-v3 pnpm --filter @mystery/api ask heimdall "Onde você estava?"   (chamada única, antiga)
 *   SAMPLING=off pnpm --filter @mystery/api ask loki "Foi você?"   (sem top_p/top_k/presence_penalty)
 *
 * Memória (RAG, Fase 4): ligada por padrão; mostra as lembranças que a busca trouxe.
 *   RAG=off pnpm ask tyr "Como você perdeu a mão?"              (sem memória, para comparar)
 *   SPEECH=speech-v1 pnpm ask tyr "Como você perdeu a mão?"     (fala antiga, sem o bloco)
 *
 * Memória por resumo (Fase 5): desligada por padrão; MEMORY=on mostra o resumo usado.
 *   MEMORY=on pnpm ask loki "Onde estava?" "Quem foi?" "Por que desconfiam?" "Foi você?"
 */
import { existsSync } from 'node:fs';
import type { KnowledgeBase, SuspectDialogue } from '@mystery/application';
import {
  ChainedSuspectDialogue,
  ConversationMemory,
  LlmSuspectDialogue,
  DEFAULT_REVEAL_PROMPT,
  DEFAULT_SPEECH_PROMPT,
  SPEECH_PROMPTS,
  SUSPECT_PROMPTS,
} from '@mystery/ai';
import { SuspectId, type Interrogation } from '@mystery/domain';
import { deathOfBaldr, OllamaClient } from '@mystery/infrastructure';
import { loadConfig } from '../config.js';
import { createKnowledgeBase } from '../knowledge.js';

const rootEnv = new URL('../../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const config = loadConfig(process.env);

const [suspectArg, ...questions] = process.argv.slice(2);
const suspect = suspectArg ? deathOfBaldr.findSuspect(SuspectId(suspectArg)) : undefined;
if (!suspect || questions.length === 0) {
  const names = deathOfBaldr.suspects.map((s) => s.id).join(', ');
  console.error(`Uso: ask <suspeito> "<pergunta>" ["<pergunta>" ...]   (suspeitos: ${names})`);
  process.exit(1);
}

const closers: (() => Promise<void>)[] = [];
const temperature = process.env.TEMPERATURE ? Number(process.env.TEMPERATURE) : undefined;
const sampling = process.env.SAMPLING === 'off' ? {} : undefined;
const llm = new OllamaClient({
  baseUrl: config.OLLAMA_BASE_URL,
  model: config.OLLAMA_MODEL,
  timeoutMs: config.LLM_TIMEOUT_MS,
});

// Padrão: a cadeia usada no jogo. PROMPT=suspect-vN: a chamada única antiga, para comparar.
let dialogue: SuspectDialogue;
let version: string;
// A memória por resumo só existe na cadeia (a chamada única antiga não a usa).
const memory =
  config.MEMORY === 'on' && !process.env.PROMPT
    ? new ConversationMemory(llm, { onError: (e) => console.warn('  [resumo falhou]', e) })
    : undefined;
if (config.MEMORY === 'on' && process.env.PROMPT) {
  console.warn('MEMORY=on é ignorado com PROMPT=...: a chamada única não usa resumo.');
}
if (process.env.PROMPT) {
  const prompt = SUSPECT_PROMPTS[process.env.PROMPT];
  if (!prompt) {
    console.error(`Prompt desconhecido. Versões: ${Object.keys(SUSPECT_PROMPTS).join(', ')}`);
    process.exit(1);
  }
  dialogue = new LlmSuspectDialogue(llm, { temperature, prompt, sampling });
  version = prompt.version;
} else {
  const speech = process.env.SPEECH ? SPEECH_PROMPTS[process.env.SPEECH] : DEFAULT_SPEECH_PROMPT;
  if (!speech) {
    console.error(`Fala desconhecida. Versões: ${Object.keys(SPEECH_PROMPTS).join(', ')}`);
    process.exit(1);
  }
  dialogue = new ChainedSuspectDialogue(llm, {
    temperature,
    sampling,
    speech,
    knowledge: rememberer(),
    memory,
  });
  version = `${DEFAULT_REVEAL_PROMPT.version} + ${speech.version}${config.RAG === 'on' ? ' + RAG' : ''}${memory ? ' + memória' : ''}`;
}

/** A busca de verdade, embrulhada para MOSTRAR o que ela trouxe (outro decorator). */
function rememberer(): KnowledgeBase | undefined {
  if (config.RAG === 'off') return undefined;
  const { db, knowledge } = createKnowledgeBase(config);
  closers.push(() => db.end());
  return {
    async search(query) {
      const found = await knowledge.search(query);
      console.log(
        `  [lembranças: ${found.map((k) => k.title.split(' — ').at(-1)).join(' | ') || 'nenhuma'}]`,
      );
      return found;
    },
  };
}

const history: Interrogation[] = [];
const revealed: string[] = [];
const started = performance.now();
for (const question of questions) {
  console.log(`\nVocê: ${question}`);
  if (memory) {
    await memory.settled(); // como no jogo, o resumo fica pronto enquanto o jogador digita
    const older = history.slice(0, -2);
    const summary = older.length > 0 ? memory.lookup(suspect, older) : null;
    if (summary) console.log(`  [resumo: ${summary}]`);
  }
  const reply = await dialogue.respond({
    caseId: deathOfBaldr.id,
    briefing: {
      title: deathOfBaldr.title,
      victim: deathOfBaldr.victim,
      summary: deathOfBaldr.summary,
    },
    suspect,
    question,
    history,
    knownClues: deathOfBaldr.testimonyCluesOf(suspect.id),
  });
  history.push({ suspectId: suspect.id, question, answer: reply.answer });
  if (reply.revealedClueId) revealed.push(reply.revealedClueId);
  console.log(`${suspect.name} (${reply.emotion}): ${reply.answer}`);
  if (reply.revealedClueId) console.log(`  [pista revelada: ${reply.revealedClueId}]`);
}
const seconds = ((performance.now() - started) / 1000).toFixed(1);

console.log(`\npistas reveladas: ${revealed.join(', ') || 'nenhuma'}`);
console.log(
  `modelo: ${config.OLLAMA_MODEL} | prompt: ${version} | amostragem: ${process.env.SAMPLING === 'off' ? 'padrão do Ollama' : 'NPC_SAMPLING'} | ${seconds}s`,
);

await Promise.all(closers.map((close) => close()));
