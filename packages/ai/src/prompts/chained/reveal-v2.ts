import { z } from 'zod';
import type { SuspectDialogueInput } from '@mystery/application';
import type { LlmMessage } from '../../llm-client.js';
import type { RevealPrompt } from './reveal-prompt.js';

/** Opção explícita para "não revelar nada" (em vez de null). */
const NONE = 'nenhuma';

/**
 * v2 do classificador. Três técnicas contra o viés para o "sim" da v1:
 *
 * 1. "Pensar" antes de decidir, DENTRO do JSON: o campo `assunto` vem antes de
 *    `pistaRevelada`. O modelo gera na ordem do schema, então decide já tendo
 *    escrito sobre o que a pergunta é.
 * 2. Opção explícita "nenhuma", listada PRIMEIRO, no lugar de null.
 * 3. Exemplos negativos (few-shot). ATENÇÃO: são perguntas diferentes das do
 *    dataset de avaliação; usar as mesmas mediria memorização, não acerto.
 */
function schema(knownClueIds: readonly string[]) {
  return z.object({
    assunto: z.string().max(120),
    pistaRevelada: z.enum([NONE, ...knownClueIds]),
  });
}

const CONTEXT_TURNS = 2;

function buildMessages(input: SuspectDialogueInput): LlmMessage[] {
  const recent = input.history
    .slice(-CONTEXT_TURNS)
    .map((t) => `Jogador: ${t.question}\n${input.suspect.name}: ${t.answer}`);
  const system = [
    'Você é o mestre de um jogo de mistério. Sua ÚNICA tarefa é classificar a pergunta do jogador.',
    '',
    `O jogador está interrogando ${input.suspect.name}, que guarda estas informações (cada uma com um id):`,
    ...input.knownClues.map((c) => `- [${c.id}] ${c.title}: ${c.description}`),
    '',
    'Faça assim:',
    '1. Em "assunto", escreva em poucas palavras SOBRE O QUE é a pergunta.',
    `2. Em "pistaRevelada", escolha o id SOMENTE se esse assunto for o MESMO de uma informação acima. Senão, escolha "${NONE}".`,
    '',
    `Quase todas as perguntas são "${NONE}": cumprimentos, perguntas genéricas ("o que você sabe?"),`,
    'perguntas sobre a vida do personagem, provocações e acusações sem um fato concreto.',
    '',
    'Exemplos (com outro personagem e outras informações):',
    '- Informação: [broken-sword] a espada foi quebrada na forja. Pergunta: "Bom dia!" → assunto: cumprimento → nenhuma',
    '- Pergunta: "Você tem medo de alguém?" → assunto: sentimentos do personagem → nenhuma',
    '- Pergunta: "Você é culpado?" → assunto: acusação genérica → nenhuma',
    '- Pergunta: "O que aconteceu com a espada?" → assunto: a espada quebrada → broken-sword',
    ...(recent.length > 0 ? ['', 'CONVERSA RECENTE (para entender o contexto):', ...recent] : []),
  ].join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: input.question },
  ];
}

export const revealPromptV2: RevealPrompt<ReturnType<typeof schema>> = {
  version: 'reveal-v2',
  buildMessages,
  // A parte fixa = o system prompt sem a conversa recente, que é o que fica no fim.
  buildWarmUp: (input) => buildMessages({ ...input, history: [], question: '' }).slice(0, 1),
  schema,
  pick: (result) => (result.pistaRevelada === NONE ? null : result.pistaRevelada),
};
