/**
 * Mostra o que a busca devolve para uma pergunta, do ponto de vista de um suspeito.
 *
 *   pnpm kb:search heimdall "Quem fez a corrente do lobo?"
 *   MODE=vector pnpm kb:search ...   (só o vetor, para comparar com a híbrida)
 */
import { CaseId, SuspectId } from '@mystery/domain';
import { knowledgeSetup } from './knowledge-setup.js';

const [suspect, ...words] = process.argv.slice(2);
if (!suspect || words.length === 0) {
  console.error(
    'Uso: pnpm kb:search <suspeito> "<pergunta>"   (ex.: heimdall "O que é a Bifröst?")',
  );
  process.exit(1);
}
const { db, knowledge } = knowledgeSetup();
try {
  const results = await knowledge.search({
    caseId: CaseId('death-of-baldr'),
    suspectId: SuspectId(suspect),
    question: words.join(' '),
    limit: Number(process.env.LIMIT ?? 4),
  });
  for (const r of results) console.log(`${r.score.toFixed(3)}  ${r.title}  [${r.id}]`);
  if (results.length === 0) console.log('(nada: rodou "pnpm ingest"?)');
} finally {
  await db.end();
}
