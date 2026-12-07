/**
 * EVAL da busca: roda o dataset rotulado em várias configurações e compara.
 *
 *   pnpm eval:retrieval
 *
 * Métricas (k = quantos trechos vão para o prompt):
 *   - hit@1: o 1º trecho já é um dos certos?
 *   - hit@3: algum dos 3 primeiros é um dos certos? (é o que importa: vão 3 ao prompt)
 *   - MRR: média de 1/posição do primeiro certo (1º = 1, 2º = 0,5, 3º = 0,33...)
 */
import type { KnowledgeBase } from '@mystery/application';
import { CaseId, SuspectId } from '@mystery/domain';
import {
  ingestKnowledge,
  loadLoreChunks,
  NORSE_LORE,
  norseLoreRetrievalCases,
  PgKnowledgeBase,
  runMigrations,
  type RetrievalCase,
} from '@mystery/infrastructure';
import { createEmbedder } from '../knowledge.js';
import { knowledgeSetup } from './knowledge-setup.js';

const K = 5;
const { config, db, embedder } = knowledgeSetup();

const withInstruction = embedder;
const withoutInstruction = createEmbedder(config, { queryInstruction: false });

const configs: [string, KnowledgeBase][] = [
  ['vetor, sem instrução', new PgKnowledgeBase(db, withoutInstruction, { mode: 'vector' })],
  ['vetor, com instrução', new PgKnowledgeBase(db, withInstruction, { mode: 'vector' })],
  ['híbrida (RRF)', new PgKnowledgeBase(db, withInstruction, { mode: 'hybrid' })],
];

/** Posição (1, 2, ...) do primeiro trecho certo, ou null se não veio nos K. */
async function firstHit(kb: KnowledgeBase, c: RetrievalCase): Promise<number | null> {
  const results = await kb.search({
    caseId: CaseId('death-of-baldr'),
    suspectId: SuspectId(c.suspectId),
    question: c.question,
    limit: K,
  });
  const at = results.findIndex((r) => c.relevant.includes(r.id));
  return at < 0 ? null : at + 1;
}

const pct = (n: number, total: number) => `${Math.round((n / total) * 100)}%`.padStart(5);

try {
  await runMigrations(db);
  const chunks = await loadLoreChunks(NORSE_LORE.dir, NORSE_LORE.prefix);
  await ingestKnowledge({ chunks, embedder, store: new PgKnowledgeBase(db, embedder) });

  // As perguntas de ACOMPANHAMENTO ("e como ele nasceu?") dependem do histórico,
  // que esta busca não vê: entram no eval:agent, não aqui. Assim os totais
  // continuam comparáveis aos da Fase 4.
  const cases = norseLoreRetrievalCases.filter((c) => !c.history);
  const followUps = norseLoreRetrievalCases.length - cases.length;
  const ranks = new Map<string, (number | null)[]>();
  for (const [name, kb] of configs) {
    const r: (number | null)[] = [];
    for (const c of cases) r.push(await firstHit(kb, c));
    ranks.set(name, r);
  }

  // Caso a caso: só os que alguma configuração errou no top 3 (os interessantes).
  console.log(`posição do 1º trecho certo (— = fora do top ${K})\n`);
  console.log(
    `${'pergunta'.padEnd(52)} ${configs.map(([n]) => n.slice(0, 12).padStart(12)).join(' ')}`,
  );
  cases.forEach((c, i) => {
    const row = configs.map(([n]) => ranks.get(n)![i] ?? null);
    if (row.every((r) => r !== null && r <= 3)) return;
    const label = `${c.suspectId}: ${c.question}`.slice(0, 50).padEnd(52);
    console.log(`${label} ${row.map((r) => String(r ?? '—').padStart(12)).join(' ')}`);
  });

  console.log(
    `\n${cases.length} perguntas (+${followUps} de acompanhamento, só no eval:agent) | k = ${K} | modelo ${config.EMBEDDING_MODEL}\n`,
  );
  console.log(`${'configuração'.padEnd(24)} hit@1 hit@3   MRR`);
  for (const [name] of configs) {
    const r = ranks.get(name)!;
    const hit = (k: number) => r.filter((x) => x !== null && x <= k).length;
    const mrr = r.reduce((sum: number, x) => sum + (x ? 1 / x : 0), 0) / cases.length;
    console.log(
      `${name.padEnd(24)} ${pct(hit(1), cases.length)} ${pct(hit(3), cases.length)} ${mrr.toFixed(2).padStart(5)}`,
    );
  }

  // Por tipo de pergunta, na híbrida e no vetor com instrução.
  console.log(`\nhit@3 por tipo de pergunta:`);
  const kinds = [...new Set(cases.map((c) => c.kind))];
  for (const kind of kinds) {
    const idx = cases.flatMap((c, i) => (c.kind === kind ? [i] : []));
    const cells = configs.map(([name]) => {
      const r = ranks.get(name)!;
      const hits = idx.filter((i) => r[i] !== null && r[i]! <= 3).length;
      return `${name}: ${hits}/${idx.length}`;
    });
    console.log(`  ${kind.padEnd(14)} ${cells.join(' | ')}`);
  }
} finally {
  await db.end();
}
