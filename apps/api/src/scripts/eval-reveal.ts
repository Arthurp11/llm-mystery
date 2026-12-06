/**
 * EVAL do classificador de pistas: roda o dataset rotulado e mede a acurácia.
 *
 *   pnpm --filter @mystery/api eval:reveal
 *   REVEAL=reveal-v1 pnpm --filter @mystery/api eval:reveal   (outra versão)
 *
 * Temperatura 0 = resultado (quase) determinístico, então uma rodada já mede.
 * É a semente das evals da Fase 7: lá entra o juiz e o CI.
 */
import { existsSync } from 'node:fs';
import { CLASSIFIER_MAX_TOKENS, DEFAULT_REVEAL_PROMPT, REVEAL_PROMPTS } from '@mystery/ai';
import { SuspectId } from '@mystery/domain';
import { deathOfBaldr, deathOfBaldrRevealCases, OllamaClient } from '@mystery/infrastructure';
import { loadConfig } from '../config.js';

const rootEnv = new URL('../../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const config = loadConfig(process.env);
const llm = new OllamaClient({
  baseUrl: config.OLLAMA_BASE_URL,
  model: config.OLLAMA_MODEL,
  timeoutMs: config.LLM_TIMEOUT_MS,
});

const reveal = process.env.REVEAL ? REVEAL_PROMPTS[process.env.REVEAL] : DEFAULT_REVEAL_PROMPT;
if (!reveal) {
  console.error(`Versão desconhecida. Versões: ${Object.keys(REVEAL_PROMPTS).join(', ')}`);
  process.exit(1);
}

let hits = 0;
let falseReveals = 0; // revelou sem dever: o pior erro para o jogo
let missedReveals = 0; // não revelou quando devia: o jogador só precisa perguntar melhor
let failures = 0; // o LLM falhou (timeout, resposta inválida): no jogo, o roteiro responderia
for (const c of deathOfBaldrRevealCases) {
  const suspect = deathOfBaldr.findSuspect(SuspectId(c.suspectId))!;
  const knownClues = deathOfBaldr.testimonyCluesOf(suspect.id);
  let result;
  try {
    result = await llm.generateObject({
      messages: reveal.buildMessages({
        caseId: deathOfBaldr.id,
        briefing: {
          title: deathOfBaldr.title,
          victim: deathOfBaldr.victim,
          summary: deathOfBaldr.summary,
        },
        suspect,
        question: c.question,
        history: [],
        knownClues,
      }),
      schema: reveal.schema(knownClues.map((k) => k.id)),
      temperature: 0,
      maxTokens: CLASSIFIER_MAX_TOKENS, // o mesmo teto do jogo: medimos o que roda de verdade
    });
  } catch (error) {
    // Um caso que falha (timeout, JSON cortado) conta como erro, mas não derruba a avaliação.
    failures++;
    console.log(`✘ ${c.suspectId.padEnd(8)} ${c.question.padEnd(45)} → FALHOU: ${String(error)}`);
    continue;
  }
  const pistaRevelada = reveal.pick(result);
  const ok = pistaRevelada === c.expected;
  if (ok) hits++;
  else if (c.expected === null) falseReveals++;
  else missedReveals++;
  console.log(
    `${ok ? '✔' : '✘'} ${c.suspectId.padEnd(8)} ${c.question.padEnd(45)} → ${pistaRevelada ?? 'null'}${ok ? '' : ` (esperado: ${c.expected ?? 'null'})`}`,
  );
}

const total = deathOfBaldrRevealCases.length;
console.log(`\nacurácia: ${hits}/${total} (${Math.round((hits / total) * 100)}%)`);
console.log(
  `revelou sem dever: ${falseReveals} | deixou de revelar: ${missedReveals} | falhas do LLM: ${failures}`,
);
console.log(`modelo: ${config.OLLAMA_MODEL} | prompt: ${reveal.version}`);
