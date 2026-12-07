/**
 * EVAL do classificador de pistas: roda os datasets rotulados (um por caso) e
 * mede a acurácia, por caso e no total.
 *
 *   pnpm --filter @mystery/api eval:reveal
 *   CASE=death-of-sigurd pnpm --filter @mystery/api eval:reveal   (só um caso)
 *   REVEAL=reveal-v1 pnpm --filter @mystery/api eval:reveal       (outra versão)
 *
 * Temperatura 0 = resultado (quase) determinístico, então uma rodada já mede.
 * É a semente das evals da Fase 7: lá entra o juiz e o CI.
 */
import { existsSync } from 'node:fs';
import { CLASSIFIER_MAX_TOKENS, DEFAULT_REVEAL_PROMPT, REVEAL_PROMPTS } from '@mystery/ai';
import { SuspectId } from '@mystery/domain';
import { ALL_CONTENT, OllamaClient } from '@mystery/infrastructure';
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

const only = process.env.CASE;
const contents = ALL_CONTENT.filter((c) => !only || c.mysteryCase.id === only);
if (contents.length === 0) {
  const ids = ALL_CONTENT.map((c) => c.mysteryCase.id).join(', ');
  console.error(`Caso desconhecido: ${only}. Casos: ${ids}`);
  process.exit(1);
}

const pct = (n: number, total: number) =>
  total === 0 ? '0/0 (sem perguntas)' : `${n}/${total} (${Math.round((n / total) * 100)}%)`;
const total = { cases: 0, hits: 0, falseReveals: 0, missedReveals: 0, failures: 0 };

for (const { mysteryCase, revealCases } of contents) {
  console.log(`\n== ${mysteryCase.title} (${mysteryCase.id})\n`);
  let hits = 0;
  let falseReveals = 0; // revelou sem dever: o pior erro para o jogo
  let missedReveals = 0; // não revelou quando devia: o jogador só precisa perguntar melhor
  let failures = 0; // o LLM falhou (timeout, resposta inválida): no jogo, o roteiro responderia
  for (const c of revealCases) {
    const suspect = mysteryCase.findSuspect(SuspectId(c.suspectId))!;
    const knownClues = mysteryCase.testimonyCluesOf(suspect.id);
    let result;
    try {
      result = await llm.generateObject({
        messages: reveal.buildMessages({
          caseId: mysteryCase.id,
          briefing: {
            title: mysteryCase.title,
            victim: mysteryCase.victim,
            summary: mysteryCase.summary,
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
      console.log(`✘ ${c.suspectId.padEnd(8)} ${c.question.padEnd(50)} → FALHOU: ${String(error)}`);
      continue;
    }
    const pistaRevelada = reveal.pick(result);
    const ok = pistaRevelada === c.expected;
    if (ok) hits++;
    else if (c.expected === null) falseReveals++;
    else missedReveals++;
    console.log(
      `${ok ? '✔' : '✘'} ${c.suspectId.padEnd(8)} ${c.question.padEnd(50)} → ${pistaRevelada ?? 'null'}${ok ? '' : ` (esperado: ${c.expected ?? 'null'})`}`,
    );
  }
  console.log(`\nacurácia: ${pct(hits, revealCases.length)}`);
  console.log(
    `revelou sem dever: ${falseReveals} | deixou de revelar: ${missedReveals} | falhas do LLM: ${failures}`,
  );
  total.cases += revealCases.length;
  total.hits += hits;
  total.falseReveals += falseReveals;
  total.missedReveals += missedReveals;
  total.failures += failures;
}

if (contents.length > 1) {
  console.log(`\n== Total (${contents.length} casos)\n`);
  console.log(`acurácia: ${pct(total.hits, total.cases)}`);
  console.log(
    `revelou sem dever: ${total.falseReveals} | deixou de revelar: ${total.missedReveals} | falhas do LLM: ${total.failures}`,
  );
}
console.log(`modelo: ${config.OLLAMA_MODEL} | prompt: ${reveal.version}`);
