/**
 * RELATÓRIO DOS TRACES: para onde foram o tempo e os tokens do LLM.
 *
 *   pnpm traces              (resumo por etapa + as últimas 5 ações em cascata)
 *   LAST=10 pnpm traces      (mais ações)
 *
 * Lê `.traces/llm.jsonl`, que a API grava com TRACES=on (o padrão).
 * p50/p95: a mediana e o "quase pior caso" (95% das chamadas foram mais rápidas).
 */
import { existsSync, readFileSync } from 'node:fs';
import type { GuardrailSpan, LlmSpan, Span } from '@mystery/ai';
import { TRACES_FILE } from '../container.js';

if (!existsSync(TRACES_FILE)) {
  console.log('Nenhum trace ainda. Jogue com a API no modo LLM (TRACES=on é o padrão).');
  process.exit(0);
}
const spans: Span[] = readFileSync(TRACES_FILE, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => JSON.parse(line) as Span);
const llm = spans.filter((s): s is LlmSpan => s.kind === 'llm');
const guardrails = spans.filter((s): s is GuardrailSpan => s.kind === 'guardrail');

const pct = (values: number[], p: number) => {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]!;
};
const s = (ms: number) => (Number.isNaN(ms) ? '   -  ' : `${(ms / 1000).toFixed(1).padStart(5)}s`);
const avg = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

console.log(`${llm.length} chamadas ao LLM, ${guardrails.length} guardrails disparados\n`);
console.log('=== Por etapa');
console.log(
  'etapa        versão                 n  erros   p50     p95   1º pedaço  tokens lidos/gerados  gera tok/s',
);
const steps = [...new Set(llm.map((x) => x.step))];
for (const step of steps) {
  const rows = llm.filter((x) => x.step === step);
  const ok = rows.filter((x) => x.ok);
  const versions = [...new Set(rows.map((x) => x.promptVersion ?? '-'))].join(',');
  const withUsage = ok.filter((x) => x.usage);
  const read = avg(withUsage.map((x) => x.usage!.promptTokens));
  const made = avg(withUsage.map((x) => x.usage!.outputTokens));
  const speed = avg(
    // O aquecimento gera 1 token só (não é geração de verdade): fica fora da velocidade.
    withUsage
      .filter((x) => x.operation !== 'prefill' && x.usage!.outputMs > 0)
      .map((x) => x.usage!.outputTokens / (x.usage!.outputMs / 1000)),
  );
  const firsts = ok.flatMap((x) => (x.firstChunkMs === null ? [] : [x.firstChunkMs]));
  console.log(
    `${step.padEnd(12)} ${versions.slice(0, 20).padEnd(20)} ${String(rows.length).padStart(3)} ` +
      `${String(rows.length - ok.length).padStart(5)}  ${s(
        pct(
          ok.map((x) => x.ms),
          50,
        ),
      )}  ${s(
        pct(
          ok.map((x) => x.ms),
          95,
        ),
      )}` +
      `   ${s(pct(firsts, 50))}   ${String(Math.round(read)).padStart(8)} / ${String(Math.round(made)).padEnd(8)}  ${speed ? speed.toFixed(1) : '-'}`,
  );
}

if (guardrails.length > 0) {
  console.log('\n=== Guardrails');
  const byRule = new Map<string, number>();
  for (const g of guardrails)
    byRule.set(`${g.stage}/${g.rule}`, (byRule.get(`${g.stage}/${g.rule}`) ?? 0) + 1);
  for (const [rule, n] of byRule) console.log(`${rule.padEnd(30)} ${n}`);
}

// Cascata: as chamadas de cada ação do jogador, no tempo, como numa ferramenta de tracing.
const last = Number(process.env.LAST ?? 5);
const traceIds = [...new Set(llm.filter((x) => x.traceId).map((x) => x.traceId!))].slice(-last);
console.log(`\n=== As últimas ${traceIds.length} ações (cascata)`);
for (const id of traceIds) {
  const rows = llm.filter((x) => x.traceId === id);
  const t0 = Math.min(...rows.map((x) => Date.parse(x.startedAt)));
  const end = Math.max(...rows.map((x) => Date.parse(x.startedAt) + x.ms));
  console.log(`\ntrace ${id}  (${s(end - t0).trim()} no total)`);
  for (const x of rows) {
    const start = Date.parse(x.startedAt) - t0;
    const bar = `${' '.repeat(Math.round(start / 500))}${'█'.repeat(Math.max(1, Math.round(x.ms / 500)))}`;
    console.log(
      `  ${x.step.padEnd(10)} ${s(start)} +${s(x.ms).trim().padEnd(6)} ${bar}${x.ok ? '' : `  ✘ ${x.error}`}`,
    );
  }
  for (const g of guardrails.filter((x) => x.traceId === id)) {
    console.log(`  guardrail  ${g.stage}/${g.rule}`);
  }
}
