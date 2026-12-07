import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { KnowledgeDocument } from '@mystery/ai';
import type { ApplicationError } from '@mystery/application';
import {
  CaseId,
  ClueId,
  INVESTIGATION_RULES,
  InvestigationId,
  SuspectId,
  type Result,
} from '@mystery/domain';
import type { Container } from '../container.js';

/**
 * SERVIDOR MCP: outra "porta de entrada" para os MESMOS casos de uso da API HTTP.
 *
 * Na Clean Architecture, HTTP e MCP são dois adapters de entrada (driving adapters):
 * cada um traduz o seu protocolo ⇄ caso de uso, e nenhuma regra mora aqui.
 * Quem "joga" agora é um cliente MCP (Claude Desktop, MCP Inspector...), não o Phaser.
 *
 * As três primitivas do MCP:
 *   - TOOLS: ações que o modelo decide chamar (começar, interrogar, examinar, acusar).
 *   - RESOURCES: dados para LER, escolhidos pela aplicação/usuário (a lore pública).
 *   - PROMPTS: modelos de mensagem que o usuário escolhe (como começar uma partida).
 *
 * Privilégio mínimo, como no RAG: as tools devolvem só o que o jogador veria no
 * jogo, e os resources expõem só a lore PÚBLICA (nada de `known_by` restrito).
 */
export function createMcpServer(container: Container, lore: readonly KnowledgeDocument[]) {
  const server = new McpServer(
    { name: 'ragnarok-files', version: '0.1.0' },
    {
      instructions:
        'Jogo de mistério nórdico: você é a völva que investiga um assassinato. ' +
        'Comece com start_investigation, examine as pistas, interrogue os suspeitos ' +
        'e, com pistas suficientes, acuse com accuse. A acusação é definitiva.',
    },
  );

  const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id em kebab-case');
  const investigationId = z.string().min(1).describe('O id devolvido por start_investigation');

  server.registerTool(
    'start_investigation',
    {
      title: 'Começar uma investigação',
      description:
        'Começa uma partida nova. Sem caseId, sorteia um caso. Devolve o id da investigação, ' +
        'o resumo do crime, os suspeitos e os lugares que podem ser examinados.',
      inputSchema: {
        caseId: Slug.optional().describe('Ex.: death-of-baldr. Omita para sortear.'),
      },
    },
    async ({ caseId }) =>
      toToolResult(
        await container.startInvestigation.execute({
          caseId: caseId === undefined ? undefined : CaseId(caseId),
        }),
      ),
  );

  server.registerTool(
    'interrogate_suspect',
    {
      title: 'Interrogar um suspeito',
      description:
        'Faz UMA pergunta a um suspeito (gasta uma das perguntas da partida). ' +
        'Se a resposta revelar uma pista, ela vem em newClue.',
      inputSchema: {
        investigationId,
        suspectId: Slug.describe('Um id da lista suspects'),
        // O limite é a regra do domínio: o schema avisa o modelo ANTES de ele errar.
        question: z
          .string()
          .max(INVESTIGATION_RULES.maxQuestionLength)
          .describe(
            `A pergunta, em português (até ${INVESTIGATION_RULES.maxQuestionLength} caracteres)`,
          ),
      },
    },
    async (args) =>
      withInvestigation(args.investigationId, (id) =>
        container.interrogateSuspect.execute({
          investigationId: id,
          suspectId: SuspectId(args.suspectId),
          question: args.question,
        }),
      ),
  );

  server.registerTool(
    'examine_clue',
    {
      title: 'Examinar um lugar',
      description: 'Examina um lugar da lista examinables e anota a pista no caderno.',
      inputSchema: { investigationId, clueId: Slug.describe('Um id da lista examinables') },
      annotations: { idempotentHint: true },
    },
    async (args) =>
      withInvestigation(args.investigationId, (id) =>
        container.examineClue.execute({ investigationId: id, clueId: ClueId(args.clueId) }),
      ),
  );

  server.registerTool(
    'accuse',
    {
      title: 'Acusar o culpado',
      description:
        'Acusa um suspeito e ENCERRA a partida (não há volta). Exige o mínimo de pistas ' +
        'informado em minCluesToAccuse. Explique o raciocínio citando as pistas.',
      inputSchema: {
        investigationId,
        suspectId: Slug.describe('O suspeito acusado'),
        reasoning: z.string().max(4000).describe('Quem, como e por quê, citando as pistas'),
      },
      annotations: { destructiveHint: true },
    },
    async (args) =>
      withInvestigation(args.investigationId, (id) =>
        container.makeAccusation.execute({
          investigationId: id,
          suspectId: SuspectId(args.suspectId),
          reasoning: args.reasoning,
        }),
      ),
  );

  // Só a lore PÚBLICA (de todos os casos): o que um segredo de suspeito diz não vaza por aqui.
  const publicLore = lore.filter((doc) => doc.public);
  const slugOf = (doc: KnowledgeDocument) => doc.id.split('/').at(-1) ?? doc.id;
  server.registerResource(
    'lore',
    new ResourceTemplate('lore://norse/{slug}', {
      list: () => ({
        resources: publicLore.map((doc) => ({
          uri: `lore://norse/${slugOf(doc)}`,
          name: doc.title,
          // A lore de um caso não ajuda (nem atrapalha) outro: o caso vai na descrição.
          description: `${doc.caseId ? `Caso ${doc.caseId}` : 'Geral'}. Fonte: ${doc.source}`,
          mimeType: 'text/markdown',
        })),
      }),
    }),
    {
      title: 'Lore nórdica (pública)',
      description: 'Os mitos que qualquer um em Asgard conhece. Úteis para a investigação.',
      mimeType: 'text/markdown',
    },
    (uri, { slug }) => {
      const wanted = Array.isArray(slug) ? slug[0] : slug; // o SDK tipa como string | string[]
      const doc = publicLore.find((d) => slugOf(d) === wanted);
      if (!doc) throw new Error(`Lore não encontrada: ${uri.href}`);
      return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text: toMarkdown(doc) }] };
    },
  );

  server.registerPrompt(
    'investigar',
    {
      title: 'Investigar um assassinato',
      description: 'Começa uma partida e conduz a investigação passo a passo.',
      argsSchema: { caseId: z.string().optional().describe('Ex.: death-of-sigurd (opcional)') },
    },
    ({ caseId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `Quero jogar Ragnarök Files${caseId ? ` no caso ${caseId}` : ''}. ` +
              'Seja a völva investigadora: comece a investigação, examine os lugares, ' +
              'interrogue os suspeitos com perguntas curtas e me mostre cada pista nova. ' +
              'Decida pelas PISTAS e falas deste caso, não pelo que você sabe dos mitos: ' +
              'aqui a história pode ser diferente. Antes de acusar, me diga quem e por quê ' +
              'e espere eu confirmar.',
          },
        },
      ],
    }),
  );

  return server;
}

/** Result do caso de uso → resultado de tool. Erro é resposta normal (isError), não exceção. */
function toToolResult<T extends object>(result: Result<T, ApplicationError>): CallToolResult {
  if (!result.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: `${result.error}: ${HINTS[result.error]}` }],
    };
  }
  return {
    content: [{ type: 'text', text: JSON.stringify(result.value, null, 2) }],
    structuredContent: result.value as Record<string, unknown>,
  };
}

/** Um id malformado não pode virar exceção: nenhuma investigação teria esse id. */
async function withInvestigation<T extends object>(
  raw: string,
  run: (id: InvestigationId) => Promise<Result<T, ApplicationError>>,
): Promise<CallToolResult> {
  let id: InvestigationId;
  try {
    id = InvestigationId(raw);
  } catch {
    return toToolResult({ ok: false, error: 'INVESTIGATION_NOT_FOUND' });
  }
  return toToolResult(await run(id));
}

/**
 * Dicas para o MODELO que joga: com elas ele se corrige sozinho na próxima chamada.
 * `Record<ApplicationError, ...>`: um código novo sem dica não compila.
 */
const HINTS: Record<ApplicationError, string> = {
  EMPTY_QUESTION: 'escreva uma pergunta.',
  QUESTION_TOO_LONG: `a pergunta passou de ${INVESTIGATION_RULES.maxQuestionLength} caracteres; seja mais direta.`,
  EMPTY_REASONING: 'explique o raciocínio (quem, como e por quê) antes de acusar.',
  CLUE_NOT_EXAMINABLE: 'essa pista surge em depoimentos; examine só ids da lista examinables.',
  CONFLICT: 'a ação anterior ainda estava em andamento; tente de novo.',
  CASE_MISMATCH: 'erro interno de conteúdo; comece outra investigação.',
  NOT_ENOUGH_CLUES: 'examine lugares ou interrogue até ter o mínimo de pistas (minCluesToAccuse).',
  NO_QUESTIONS_LEFT: 'as perguntas acabaram; agora só resta acusar.',
  REPEATED_QUESTION: 'essa pergunta já foi feita a este suspeito; pergunte outra coisa.',
  UNKNOWN_SUSPECT: 'use um id da lista suspects devolvida por start_investigation.',
  UNKNOWN_CLUE: 'use um id da lista examinables devolvida por start_investigation.',
  INVESTIGATION_NOT_FOUND: 'id desconhecido (o servidor pode ter reiniciado); comece outra.',
  INVESTIGATION_CLOSED: 'a partida já terminou; comece outra com start_investigation.',
  CASE_NOT_FOUND: 'caso inexistente; omita caseId para sortear.',
};

function toMarkdown(doc: KnowledgeDocument): string {
  const sections = doc.sections.map((s) => `## ${s.heading}\n\n${s.body}`).join('\n\n');
  return `# ${doc.title}\n\n_Fonte: ${doc.source}_\n\n${sections}\n`;
}
