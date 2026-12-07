/**
 * MEDIÇÃO DE LATÊNCIA: para onde vai o tempo de uma pergunta ao suspeito.
 *
 *   pnpm eval:latency
 *   SPEECH=speech-v3 pnpm eval:latency     (compara versões do prompt da fala)
 *   WARMUP=off pnpm eval:latency           (sem aquecer ao abrir a conversa)
 *   WARMUP=quick pnpm eval:latency         (jogador RÁPIDO: pergunta 1,5 s depois de abrir,
 *                                           com o aquecimento ainda na fila)
 *
 * O mesmo caminho do jogo (cadeia + RAG + streaming), medindo por pergunta:
 *   - 1ª palavra: do envio até o 1º pedaço da fala (o que o jogador sente);
 *   - total: até a fala terminar;
 *   - tempo LENDO o prompt, por chamada (classificador e fala). O que o Ollama
 *     reaproveita do cache de prefixo não é relido: menos tempo = cache funcionando.
 *     (A contagem de tokens da API inclui a parte do cache, por isso medimos o tempo.)
 *
 * Começa DESCARREGANDO o modelo (zera o cache do Ollama) e aquecendo só o
 * modelo, com um prompt qualquer: o carregamento não entra na conta, e o cache
 * de rodadas anteriores não distorce a medida.
 */
import type { SuspectDialogueInput } from '@mystery/application';
import {
  ChainedSuspectDialogue,
  DEFAULT_SPEECH_PROMPT,
  SPEECH_PROMPTS,
  speechSchema,
  type GenerateObjectRequest,
  type LlmClient,
} from '@mystery/ai';
import { SuspectId, type Interrogation } from '@mystery/domain';
import {
  deathOfBaldr,
  FailSoftKnowledgeBase,
  OllamaClient,
  type OllamaUsage,
} from '@mystery/infrastructure';
import type { z } from 'zod';
import { knowledgeSetup } from './knowledge-setup.js';

/** Perguntas variadas (crime e lore): o cache tem que ajudar com perguntas DIFERENTES. */
const CONVERSATIONS: Record<string, string[]> = {
  loki: [
    'Onde você estava quando Baldr morreu?',
    'Você já se transformou num animal?',
    'O que você acha de Höðr?',
    'Quem são os seus filhos?',
  ],
  tyr: [
    'Como você perdeu a mão?',
    'O que você viu hoje de manhã?',
    'O que é Gleipnir?',
    'Você confia em Loki?',
  ],
};

const speech = process.env.SPEECH ? SPEECH_PROMPTS[process.env.SPEECH] : DEFAULT_SPEECH_PROMPT;
if (!speech) {
  console.error(`Fala desconhecida. Versões: ${Object.keys(SPEECH_PROMPTS).join(', ')}`);
  process.exit(1);
}

/** on: o jogador digita devagar (o aquecimento termina antes); quick: pergunta logo. */
const warmUpMode =
  process.env.WARMUP === 'off' ? 'off' : process.env.WARMUP === 'quick' ? 'quick' : 'on';
const warmUpOn = warmUpMode !== 'off';
const QUICK_PLAYER_MS = 1500;
const { config, db, knowledge } = knowledgeSetup();

/** DECORATOR: etiqueta cada chamada (classificador ou fala) e guarda as métricas do Ollama. */
type Call = 'classificador' | 'fala' | 'aquecimento';
let current: Call = 'classificador';
const usages: { call: Call; usage: OllamaUsage }[] = [];
const ollama = new OllamaClient({
  baseUrl: config.OLLAMA_BASE_URL,
  model: config.OLLAMA_MODEL,
  timeoutMs: config.LLM_TIMEOUT_MS,
  onUsage: (usage) => usages.push({ call: current, usage }),
});
// Um cliente só para o aquecimento: no modo "quick" ele roda JUNTO com a pergunta,
// e uma etiqueta global (`current`) atribuiria as métricas à chamada errada.
const ollamaWarm = new OllamaClient({
  baseUrl: config.OLLAMA_BASE_URL,
  model: config.OLLAMA_MODEL,
  timeoutMs: config.LLM_TIMEOUT_MS,
  onUsage: (usage) => usages.push({ call: 'aquecimento', usage }),
});
const llm: LlmClient = {
  generateObject<S extends z.ZodType>(request: GenerateObjectRequest<S>) {
    current = (request.schema as z.ZodType) === speechSchema ? 'fala' : 'classificador';
    return ollama.generateObject(request);
  },
  chatWithTools: (request) => ollama.chatWithTools(request),
  // Métodos OPCIONAIS somem num decorator se ninguém repassar: sem esta linha,
  // a cadeia acha que o provedor não tem cache e não aquece (sem erro nenhum).
  prefill: (request) => ollamaWarm.prefill(request),
};
const dialogue = new ChainedSuspectDialogue(llm, {
  speech,
  knowledge: new FailSoftKnowledgeBase(knowledge, (e) => console.warn('busca falhou:', e)),
});

async function ollamaApi(path: string, body: object) {
  const res = await fetch(`${config.OLLAMA_BASE_URL.replace(/\/+$/, '')}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: config.OLLAMA_MODEL, ...body }),
  });
  if (!res.ok) throw new Error(`Ollama ${path}: ${res.status} ${await res.text()}`);
  await res.json();
}

interface Row {
  readonly suspect: string;
  readonly turn: number;
  readonly classifierReadS: number;
  readonly speechReadS: number;
  readonly speechTokens: number;
  readonly firstWordS: number;
  readonly totalS: number;
}

const sec = (ms: number) => ms / 1000;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1);
const f1 = (x: number) => x.toFixed(1).padStart(5);
const tok = (x: number) => String(Math.round(x)).padStart(5);

try {
  // Zera o cache: descarrega o modelo (keep_alive 0) e recarrega com um prompt que não tem nada a ver.
  await ollamaApi('/api/generate', { keep_alive: 0 });
  await ollamaApi('/api/chat', {
    messages: [{ role: 'user', content: 'Diga ok.' }],
    think: false,
    stream: false,
    options: { num_predict: 1 },
  });
  await knowledge.search({
    caseId: deathOfBaldr.id,
    suspectId: SuspectId('loki'),
    question: 'aquecer o embedder',
    limit: 1,
  });

  const rows: Row[] = [];
  console.log(
    `prompt da fala: ${speech.version} | aquecimento: ${warmUpMode} | modelo ${config.OLLAMA_MODEL}\n`,
  );
  console.log('suspeito  nº | leitura (s): classif.  fala | prompt fala | 1ª palavra  total');
  for (const [suspectId, questions] of Object.entries(CONVERSATIONS)) {
    const suspect = deathOfBaldr.findSuspect(SuspectId(suspectId))!;
    const history: Interrogation[] = [];
    if (warmUpOn) {
      // Como no jogo: abriu a conversa → aquece; o jogador ainda está digitando.
      const t = performance.now();
      const warming = dialogue
        .warmUp({
          caseId: deathOfBaldr.id,
          briefing: {
            title: deathOfBaldr.title,
            victim: deathOfBaldr.victim,
            summary: deathOfBaldr.summary,
          },
          suspect,
          history: [],
          knownClues: deathOfBaldr.testimonyCluesOf(suspect.id),
        })
        .catch((error: unknown) => console.warn('aquecimento falhou:', error));
      if (warmUpMode === 'quick') {
        // Jogador rápido: pergunta antes de o aquecimento terminar (a pergunta entra na fila).
        await new Promise((resolve) => setTimeout(resolve, QUICK_PLAYER_MS));
        console.log(
          `${suspect.id.padEnd(9)} perguntou ${QUICK_PLAYER_MS / 1000} s depois de abrir`,
        );
      } else {
        await warming;
        console.log(
          `${suspect.id.padEnd(9)} aquecimento (enquanto o jogador digita): ${f1(sec(performance.now() - t))} s`,
        );
      }
    }
    for (const [i, question] of questions.entries()) {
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
      usages.length = 0;
      const t0 = performance.now();
      let firstWord: number | undefined;
      const reply = await dialogue.respond(input, {
        onAnswerDelta: () => (firstWord ??= performance.now()),
      });
      const t1 = performance.now();
      history.push({ suspectId: suspect.id, question, answer: reply.answer });

      const of = (call: Call) => usages.filter((u) => u.call === call).map((u) => u.usage);
      const readS = (call: Call) => sec(of(call).reduce((n, u) => n + u.promptMs, 0));
      const row: Row = {
        suspect: suspect.id,
        turn: i + 1,
        classifierReadS: readS('classificador'),
        speechReadS: readS('fala'),
        speechTokens: of('fala').reduce((n, u) => n + u.promptTokens, 0),
        firstWordS: sec((firstWord ?? t1) - t0),
        totalS: sec(t1 - t0),
      };
      rows.push(row);
      console.log(
        `${row.suspect.padEnd(9)} ${row.turn}  |              ${f1(row.classifierReadS)} ${f1(row.speechReadS)} | ${tok(row.speechTokens)} tok   |      ${f1(row.firstWordS)}  ${f1(row.totalS)}   ${reply.answer.slice(0, 50)}`,
      );
    }
  }

  const summary = (label: string, subset: Row[]) =>
    console.log(
      `${label.padEnd(28)} leitura: classif. ${f1(mean(subset.map((r) => r.classifierReadS)))} s | fala ${f1(mean(subset.map((r) => r.speechReadS)))} s | 1ª palavra ${f1(mean(subset.map((r) => r.firstWordS)))} s | total ${f1(mean(subset.map((r) => r.totalS)))} s`,
    );
  console.log(
    `\n=== Médias (${speech.version}${warmUpOn ? ` + aquecimento (${warmUpMode})` : ''})\n`,
  );
  summary(
    '1ª pergunta ao suspeito',
    rows.filter((r) => r.turn === 1),
  );
  summary(
    'perguntas seguintes',
    rows.filter((r) => r.turn > 1),
  );
  summary('todas', rows);
} finally {
  await db.end();
}
