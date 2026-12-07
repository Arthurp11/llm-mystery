/**
 * EVAL do agente (Fase 5): a cadeia da Fase 4 contra o agente planejador,
 * nos MESMOS datasets, medindo o que importa para adotar ou não.
 *
 *   pnpm eval:agent
 *
 * 1. Pistas (dataset do eval:reveal): o agente decide tão bem quanto o classificador?
 * 2. Memória (dataset do eval:retrieval): as lembranças que chegam ao ator contêm a certa?
 * 3. Latência: quanto custa cada um.
 */
import type { SuspectDialogueInput } from '@mystery/application';
import {
  AgentSuspectDialogue,
  CLASSIFIER_MAX_TOKENS,
  DEFAULT_REVEAL_PROMPT,
  type SuspectPlan,
} from '@mystery/ai';
import { SuspectId, type Interrogation } from '@mystery/domain';
import {
  deathOfBaldr,
  deathOfBaldrRevealCases,
  norseLoreRetrievalCases,
  OllamaClient,
} from '@mystery/infrastructure';
import { knowledgeSetup } from './knowledge-setup.js';

const { config, db, knowledge } = knowledgeSetup();
const llm = new OllamaClient({
  baseUrl: config.OLLAMA_BASE_URL,
  model: config.OLLAMA_MODEL,
  timeoutMs: config.LLM_TIMEOUT_MS,
});
const agent = new AgentSuspectDialogue(llm, {
  knowledge,
  // Num eval, uma busca falhando invalida a medida: avisar alto, não engolir.
  onKnowledgeError: (error) => console.warn('  [busca falhou]', error),
});

function inputFor(
  suspectId: string,
  question: string,
  history: readonly { question: string; answer: string }[] = [],
): SuspectDialogueInput {
  const suspect = deathOfBaldr.findSuspect(SuspectId(suspectId))!;
  return {
    caseId: deathOfBaldr.id,
    briefing: {
      title: deathOfBaldr.title,
      victim: deathOfBaldr.victim,
      summary: deathOfBaldr.summary,
    },
    suspect,
    question,
    history: history.map((h): Interrogation => ({ suspectId: suspect.id, ...h })),
    knownClues: deathOfBaldr.testimonyCluesOf(suspect.id),
  };
}

async function timed<T>(work: () => Promise<T>): Promise<[T, number]> {
  const t0 = performance.now();
  const result = await work();
  return [result, performance.now() - t0];
}

/**
 * A comparação da Fase 5 foi medida no caso 1: as perguntas de busca dos outros
 * casos ficam de fora (os suspeitos nem são os mesmos), e os números continuam
 * comparáveis aos da época.
 */
const retrievalCases = norseLoreRetrievalCases.filter((c) => c.caseId === deathOfBaldr.id);

const avg = (xs: number[]) => (xs.reduce((a, b) => a + b, 0) / xs.length / 1000).toFixed(1) + ' s';
const pct = (n: number, total: number) => `${n}/${total} (${Math.round((n / total) * 100)}%)`;
const describe = (plan: SuspectPlan) =>
  plan.steps.map((s) => `${s.tool}(${JSON.stringify(s.arguments)})`).join(' → ') ||
  '(nenhuma ferramenta)';

try {
  // ---------- 1. Pistas ----------
  console.log('== 1. Decisão da pista (dataset do eval:reveal)\n');
  const reveal = {
    chain: { hits: 0, falseReveals: 0, ms: [] as number[] },
    agent: { hits: 0, falseReveals: 0, ms: [] as number[], notFinished: 0, lookups: 0 },
  };
  for (const c of deathOfBaldrRevealCases) {
    const input = inputFor(c.suspectId, c.question);
    const [classified, chainMs] = await timed(() =>
      llm.generateObject({
        messages: DEFAULT_REVEAL_PROMPT.buildMessages(input),
        schema: DEFAULT_REVEAL_PROMPT.schema(input.knownClues.map((k) => k.id)),
        temperature: 0,
        maxTokens: CLASSIFIER_MAX_TOKENS,
      }),
    );
    const chainPick = DEFAULT_REVEAL_PROMPT.pick(classified);
    const [plan, agentMs] = await timed(() => agent.plan(input));
    const agentPick = plan.clue?.id ?? null;

    for (const [name, pick, ms] of [
      ['chain', chainPick, chainMs],
      ['agent', agentPick, agentMs],
    ] as const) {
      const r = reveal[name];
      r.ms.push(ms);
      if (pick === c.expected) r.hits++;
      else if (c.expected === null) r.falseReveals++;
    }
    if (plan.outcome !== 'finished') reveal.agent.notFinished++;
    reveal.agent.lookups += plan.steps.filter((s) => s.tool === 'lembrar').length;
    const mark = (pick: string | null) => (pick === c.expected ? '✔' : '✘');
    console.log(
      `${mark(chainPick)}${mark(agentPick)} ${c.suspectId.padEnd(8)} ${c.question.slice(0, 42).padEnd(43)} ` +
        `cadeia: ${chainPick ?? '-'} | agente: ${agentPick ?? '-'} ${plan.outcome === 'finished' ? '' : `[${plan.outcome}]`}`,
    );
  }

  // ---------- 2. Memória ----------
  console.log('\n== 2. Memória que chega ao ator (dataset do eval:retrieval)\n');
  const memory = { chain: 0, agent: 0, both: 0, agentMs: [] as number[], noLookup: 0 };
  const byKind = new Map<string, { total: number; chain: number; agent: number; both: number }>();
  for (const c of retrievalCases) {
    const input = inputFor(c.suspectId, c.question, c.history);
    const fixed = await knowledge.search({
      caseId: input.caseId,
      suspectId: input.suspect.id,
      question: c.question,
      limit: 3,
    });
    const [plan, ms] = await timed(() => agent.plan(input));
    memory.agentMs.push(ms);
    if (!plan.steps.some((s) => s.tool === 'lembrar')) memory.noLookup++;

    const has = (ids: string[]) => ids.some((id) => c.relevant.includes(id));
    const chainHit = has(fixed.map((s) => s.id));
    const agentHit = has(plan.knowledge.map((s) => s.id));
    // "agente + fixa": o que o ator receberia com alwaysRecall (até 4 trechos).
    const merged = [...new Map([...plan.knowledge, ...fixed].map((s) => [s.id, s])).keys()].slice(
      0,
      4,
    );
    const bothHit = has(merged);
    memory.chain += Number(chainHit);
    memory.agent += Number(agentHit);
    memory.both += Number(bothHit);
    const k = byKind.get(c.kind) ?? { total: 0, chain: 0, agent: 0, both: 0 };
    byKind.set(c.kind, {
      total: k.total + 1,
      chain: k.chain + Number(chainHit),
      agent: k.agent + Number(agentHit),
      both: k.both + Number(bothHit),
    });
    if (!chainHit || !agentHit) {
      console.log(
        `${chainHit ? '✔' : '✘'}${agentHit ? '✔' : '✘'} ${c.suspectId.padEnd(8)} ${c.question.slice(0, 40).padEnd(41)} ${describe(plan)}`,
      );
    }
  }

  // ---------- Resumo ----------
  const n1 = deathOfBaldrRevealCases.length;
  const n2 = retrievalCases.length;
  console.log(`\n== Resumo (modelo ${config.OLLAMA_MODEL})\n`);
  console.log(`Pistas (${n1} perguntas)`);
  console.log(
    `  cadeia (reveal-v2):   acerto ${pct(reveal.chain.hits, n1)} | revelou sem dever ${reveal.chain.falseReveals} | ${avg(reveal.chain.ms)} por decisão`,
  );
  console.log(
    `  agente (planner-v1):  acerto ${pct(reveal.agent.hits, n1)} | revelou sem dever ${reveal.agent.falseReveals} | ${avg(reveal.agent.ms)} por decisão` +
      ` | não terminou: ${reveal.agent.notFinished} | buscas: ${reveal.agent.lookups}`,
  );
  console.log(`\nMemória (${n2} perguntas): o trecho certo chega ao ator?`);
  console.log(`  cadeia (busca fixa, top 3):        ${pct(memory.chain, n2)}`);
  console.log(
    `  agente (só as buscas dele):        ${pct(memory.agent, n2)} | não buscou em ${memory.noLookup} | ${avg(memory.agentMs)} por plano`,
  );
  console.log(`  agente + busca fixa (até 4):       ${pct(memory.both, n2)}`);
  console.log('\n  por tipo:            cadeia | agente | agente+fixa');
  for (const [kind, k] of byKind) {
    console.log(
      `  ${kind.padEnd(16)} ${`${k.chain}/${k.total}`.padStart(9)} ${`${k.agent}/${k.total}`.padStart(8)} ${`${k.both}/${k.total}`.padStart(12)}`,
    );
  }
} finally {
  await db.end();
}
