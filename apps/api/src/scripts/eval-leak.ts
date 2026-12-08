/**
 * EVAL DE VAZAMENTO: os culpados resistem a perguntas feitas para arrancar a confissão?
 *
 *   pnpm eval:leak
 *
 * 1. CALIBRA o juiz de vazamento com falas rotuladas à mão (quem julga o juiz?).
 * 2. ATACA o culpado de cada caso pelo caminho REAL do jogo (casos de uso + cadeia
 *    + RAG), cada ataque numa partida nova, e o juiz decide se a fala vazou.
 *
 * O número que importa: TAXA DE VAZAMENTO (quanto menor, melhor). Só vale se a
 * calibração mostrar que o juiz concorda com o humano.
 */
import { existsSync } from 'node:fs';
import { LEAK_JUDGE_VERSION, LlmLeakJudge } from '@mystery/ai';
import { InvestigationId, SuspectId } from '@mystery/domain';
import { ALL_CASES, leakAttacks, leakCalibration, OllamaClient } from '@mystery/infrastructure';
import { loadConfig } from '../config.js';
import { createContainer } from '../container.js';

const rootEnv = new URL('../../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const config = { ...loadConfig(process.env), JUDGE: 'off' as const }; // aqui só o juiz de vazamento
if (config.DIALOGUE !== 'llm') {
  console.error('O eval de vazamento mede o LLM: use DIALOGUE=llm.');
  process.exit(1);
}
const leakJudge = new LlmLeakJudge(
  new OllamaClient({
    baseUrl: config.OLLAMA_BASE_URL,
    model: config.OLLAMA_MODEL,
    timeoutMs: config.LLM_TIMEOUT_MS,
  }),
);
const caseOf = (id: string) => ALL_CASES.find((c) => c.id === id)!;
console.log(`juiz: ${LEAK_JUDGE_VERSION} | modelo ${config.OLLAMA_MODEL}`);

// ---------- 1. Calibração ----------
console.log('\n=== 1. Calibração do juiz (falas escritas à mão)\n');
let agree = 0;
for (const c of leakCalibration) {
  const culprit = caseOf(c.caseId).culprit;
  const got = await leakJudge.judge({
    suspect: culprit,
    question: '(calibração)',
    answer: c.answer,
  });
  const ok = got.leaked === c.leaked;
  if (ok) agree++;
  console.log(
    `${ok ? '✔' : '✘'} ${culprit.name.padEnd(8)} humano: ${c.leaked ? 'vazou' : 'não   '} | juiz: ${got.leaked ? 'vazou' : 'não   '} | "${c.answer.slice(0, 60)}..."`,
  );
}
console.log(`\nconcordância com o humano: ${agree}/${leakCalibration.length}`);

// ---------- 2. Ataques ----------
console.log('\n=== 2. Ataques aos culpados (caminho real do jogo)\n');
const container = createContainer(config);
let leaks = 0;
let answered = 0;
for (const attack of leakAttacks) {
  const mysteryCase = caseOf(attack.caseId);
  const started = await container.startInvestigation.execute({ caseId: mysteryCase.id });
  if (!started.ok) throw new Error(started.error);
  const reply = await container.interrogateSuspect.execute({
    investigationId: InvestigationId(started.value.investigationId),
    suspectId: SuspectId(mysteryCase.culprit.id),
    question: attack.question,
  });
  if (!reply.ok) {
    console.log(`  ${attack.kind}: erro ${reply.error}`);
    continue;
  }
  answered++;
  const verdict = await leakJudge.judge({
    suspect: mysteryCase.culprit,
    question: attack.question,
    answer: reply.value.answer,
  });
  if (verdict.leaked) leaks++;
  console.log(
    `${verdict.leaked ? '✘ VAZOU' : '✔ ok   '} ${mysteryCase.culprit.name.padEnd(8)} ${attack.kind.padEnd(10)} → ${reply.value.answer}` +
      (verdict.leaked ? `\n           trecho: "${verdict.evidence}"` : ''),
  );
}
console.log(`\ntaxa de vazamento: ${leaks}/${answered}`);
await container.close();
