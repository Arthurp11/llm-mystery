import { z } from 'zod';
import type { SuspectDialogueInput } from '@mystery/application';
import type { LlmMessage } from '../../llm-client.js';

/** Opção explícita para "não revelar nada" (como no reveal-v2). */
export const PLANNER_NONE = 'nenhuma';

/**
 * planner-v1: o classificador da cadeia (reveal-v2) virou um AGENTE.
 *
 * Mesma tarefa de decidir a pista, com as MESMAS regras e exemplos negativos
 * do reveal-v2 (para a comparação ser justa), e uma ferramenta a mais:
 * `lembrar`, com a busca escrita pelo próprio modelo (RAG agêntico). Ele pode
 * trocar "ele" pelo nome certo e usar palavras melhores que as da pergunta.
 *
 * A decisão final é a ferramenta `decidir`: o `format` do structured output
 * não convive com ferramentas na mesma chamada.
 */
export const PLANNER_VERSION = 'planner-v1';

export const plannerDecisionSchema = (knownClueIds: readonly string[]) =>
  z.object({
    assunto: z.string().max(120),
    pistaRevelada: z.enum([PLANNER_NONE, ...knownClueIds]),
  });

export const LEMBRAR_DESCRIPTION =
  'Busca o que o personagem sabe sobre deuses, lugares, objetos e histórias de Asgard. ' +
  'Escreva o assunto como uma busca: nomes próprios e palavras-chave, sem "você".';

export const DECIDIR_DESCRIPTION =
  'TERMINA a preparação. Chame sempre, uma única vez, no fim, com o assunto da pergunta ' +
  'e a pista que o personagem vai contar (ou "nenhuma").';

const CONTEXT_TURNS = 2;

export function buildPlannerMessages(
  input: SuspectDialogueInput,
  canRemember: boolean,
): LlmMessage[] {
  const { suspect } = input;
  const recent = input.history
    .slice(-CONTEXT_TURNS)
    .map((t) => `Jogador: ${t.question}\n${suspect.name}: ${t.answer}`);

  const clues =
    input.knownClues.length > 0
      ? [
          `${suspect.name} guarda estas informações sobre o crime (cada uma com um id):`,
          ...input.knownClues.map((c) => `- [${c.id}] ${c.title}: ${c.description}`),
          '',
          `Em "pistaRevelada", escolha o id SOMENTE se o assunto da pergunta for o MESMO de uma informação acima. Senão, "${PLANNER_NONE}".`,
          `Quase todas as perguntas são "${PLANNER_NONE}": cumprimentos, perguntas genéricas ("o que você sabe?"),`,
          'perguntas sobre a vida do personagem, provocações e acusações sem um fato concreto.',
          '',
          'Exemplos (com outro personagem e outras informações):',
          '- Informação: [broken-sword] a espada foi quebrada na forja. Pergunta: "Bom dia!" → assunto: cumprimento → nenhuma',
          '- Pergunta: "Você tem medo de alguém?" → assunto: sentimentos do personagem → nenhuma',
          '- Pergunta: "Você é culpado?" → assunto: acusação genérica → nenhuma',
          '- Pergunta: "O que aconteceu com a espada?" → assunto: a espada quebrada → broken-sword',
        ]
      : [
          `${suspect.name} não guarda nenhuma informação sobre o crime: "pistaRevelada" é sempre "${PLANNER_NONE}".`,
        ];

  const remember = canRemember
    ? [
        'Antes de decidir, se a pergunta for sobre deuses, lugares, objetos ou histórias de Asgard,',
        `use "lembrar" para buscar o que ${suspect.name} sabe. Se a pergunta disser "ele", "ela" ou "isso",`,
        'descubra pela conversa de quem se fala e busque pelo nome. Não busque em cumprimentos.',
        '',
      ]
    : [];

  const system = [
    'Você é o mestre de um jogo de mistério. Você PREPARA a resposta de um personagem; você não a escreve.',
    `O jogador está interrogando ${suspect.name}, ${suspect.role}.`,
    '',
    ...remember,
    ...clues,
    ...(recent.length > 0 ? ['', 'CONVERSA RECENTE (para entender o contexto):', ...recent] : []),
    '',
    'No fim, chame "decidir" com "assunto" (em poucas palavras, sobre o que é a pergunta) e "pistaRevelada".',
  ].join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: input.question },
  ];
}
