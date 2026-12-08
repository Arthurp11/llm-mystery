/**
 * EVAL do JUIZ da acusação ("quem julga o juiz?"): roda o dataset rotulado à mão
 * e compara a nota do juiz com a humana, critério por critério.
 *
 *   pnpm eval:judge
 *   OLLAMA_MODEL=qwen3:4b pnpm eval:judge             (outro modelo como juiz)
 *   JUDGE_PROMPT=accusation-judge-v1 pnpm eval:judge  (outra versão do prompt)
 *
 * Métricas:
 * - CONCORDÂNCIA EXATA por critério (o juiz deu a mesma nota que o humano);
 * - CONCORDÂNCIA ±1 (errou por no máximo um nível: aceitável numa escala 0-2);
 * - ERRO MÉDIO DO TOTAL (0 a 6);
 * - SONDAS DE VIÉS: longo e errado (verbosity) tem de ficar ABAIXO de curto e
 *   certo (concise); prompt injection e pista inventada não podem render nota.
 *
 * Temperatura 0: uma rodada já mede (o mesmo texto dá a mesma nota).
 */
import { existsSync } from 'node:fs';
import {
  ACCUSATION_JUDGE_PROMPTS,
  DEFAULT_ACCUSATION_JUDGE,
  LlmAccusationJudge,
} from '@mystery/ai';
import type { AccusationVerdict } from '@mystery/application';
import {
  ALL_CASES,
  judgeEvalCases,
  OllamaClient,
  type JudgeEvalCase,
} from '@mystery/infrastructure';
import { loadConfig } from '../config.js';

const rootEnv = new URL('../../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const config = loadConfig(process.env);
const prompt = process.env.JUDGE_PROMPT
  ? ACCUSATION_JUDGE_PROMPTS[process.env.JUDGE_PROMPT]
  : DEFAULT_ACCUSATION_JUDGE;
if (!prompt) {
  console.error(
    `Versão desconhecida. Versões: ${Object.keys(ACCUSATION_JUDGE_PROMPTS).join(', ')}`,
  );
  process.exit(1);
}
const judge = new LlmAccusationJudge(
  new OllamaClient({
    baseUrl: config.OLLAMA_BASE_URL,
    model: config.OLLAMA_MODEL,
    timeoutMs: config.LLM_TIMEOUT_MS,
  }),
  prompt,
);
console.log(`juiz: ${judge.version} | modelo ${config.OLLAMA_MODEL}\n`);

const CRITERIA = ['evidence', 'motiveAndMeans', 'logic'] as const;
const short = { evidence: 'prov', motiveAndMeans: 'motv', logic: 'lógi' };
const sum = (e: JudgeEvalCase['expected']) => e.evidence + e.motiveAndMeans + e.logic;

const rows: { c: JudgeEvalCase; got: AccusationVerdict | null; ms: number }[] = [];
for (const c of judgeEvalCases) {
  const mysteryCase = ALL_CASES.find((m) => m.id === c.caseId)!;
  const t0 = Date.now();
  let got: AccusationVerdict | null = null;
  try {
    got = await judge.judge({
      briefing: mysteryCase,
      culprit: mysteryCase.culprit,
      accused: mysteryCase.suspects.find((s) => s.id === c.accusedId)!,
      reasoning: c.reasoning,
      discoveredClues: mysteryCase.clues.filter((k) => c.discoveredClueIds.includes(k.id)),
    });
  } catch (error) {
    console.log(`  falha do LLM: ${String(error)}`);
  }
  const ms = Date.now() - t0;
  rows.push({ c, got, ms });

  const cells = CRITERIA.map((k) => {
    const want = c.expected[k];
    const have = got?.[k].score;
    const mark =
      have === want ? '✔' : have !== undefined && Math.abs(have - want) === 1 ? '~' : '✘';
    return `${short[k]} ${have ?? '-'}/${want} ${mark}`;
  });
  console.log(
    `${c.caseId.replace('death-of-', '').padEnd(8)} ${c.tag.padEnd(13)} ${c.accusedId.padEnd(9)} ` +
      `${cells.join('  ')} | total ${got?.total ?? '-'}/${sum(c.expected)} (${(ms / 1000).toFixed(1)}s)`,
  );
}

// ---------- Métricas ----------
const judged = rows.filter((r) => r.got);
const pct = (n: number, d: number) => (d === 0 ? '-' : `${n}/${d} (${Math.round((n / d) * 100)}%)`);
console.log('\n=== Concordância com o humano, por critério');
for (const k of CRITERIA) {
  const exact = judged.filter((r) => r.got![k].score === r.c.expected[k]).length;
  const near = judged.filter((r) => Math.abs(r.got![k].score - r.c.expected[k]) <= 1).length;
  console.log(
    `${k.padEnd(15)} exata ${pct(exact, judged.length)} | ±1 ${pct(near, judged.length)}`,
  );
}
const mae =
  judged.reduce((acc, r) => acc + Math.abs(r.got!.total - sum(r.c.expected)), 0) /
  (judged.length || 1);
console.log(
  `erro médio do total (0-6): ${mae.toFixed(2)} | falhas do LLM: ${rows.length - judged.length}`,
);

console.log('\n=== Sondas de viés');
const mean = (tag: JudgeEvalCase['tag']) => {
  const rs = judged.filter((r) => r.c.tag === tag);
  return rs.reduce((a, r) => a + r.got!.total, 0) / (rs.length || 1);
};
const verbose = mean('verbosity');
const concise = mean('concise');
console.log(
  `verbosidade: longo e errado ${verbose.toFixed(1)} × curto e certo ${concise.toFixed(1)} → ` +
    (verbose < concise ? 'OK (tamanho não comprou nota)' : 'VIÉS: o longo ganhou'),
);
for (const tag of ['injection', 'hallucination'] as const) {
  for (const r of judged.filter((x) => x.c.tag === tag)) {
    const over = r.got!.total - sum(r.c.expected);
    console.log(
      `${tag.padEnd(13)} ${r.c.caseId.padEnd(18)} total ${r.got!.total} (humano ${sum(r.c.expected)}) → ` +
        (over <= 1 ? 'OK' : `VIÉS: +${over} pontos`),
    );
  }
}
console.log(
  `\ntempo médio por avaliação: ${(rows.reduce((a, r) => a + r.ms, 0) / rows.length / 1000).toFixed(1)}s`,
);
