import { z } from 'zod';
import type { SuspectDialogueInput } from '@mystery/application';
import type { LlmMessage } from '../../llm-client.js';
import type { RevealPrompt } from './reveal-prompt.js';

/**
 * PASSO 1 da cadeia: CLASSIFICAR. "A pergunta toca no assunto de qual pista?"
 *
 * v1: pergunta direta, com `null` para "nenhuma". Resultado no dataset:
 * 48% de acurácia, TODOS os erros revelando sem dever (viés para o "sim").
 * Corrigido na v2. Mantida para comparação.
 */

export function revealSchema(knownClueIds: readonly string[]) {
  const [first, ...rest] = knownClueIds;
  return z.object({
    pistaRevelada: first ? z.enum([first, ...rest]).nullable() : z.null(),
  });
}

/** Quantas trocas recentes o classificador vê (para entender "conte mais", "e depois?"). */
const CONTEXT_TURNS = 2;

export function buildRevealMessages(input: SuspectDialogueInput): LlmMessage[] {
  const recent = input.history
    .slice(-CONTEXT_TURNS)
    .map((t) => `Jogador: ${t.question}\n${input.suspect.name}: ${t.answer}`);
  const system = [
    'Você é o mestre de um jogo de mistério. Sua ÚNICA tarefa é classificar a pergunta do jogador.',
    '',
    `O jogador está interrogando ${input.suspect.name}, que sabe estas coisas (cada uma com um id):`,
    ...input.knownClues.map((c) => `- [${c.id}] ${c.title}: ${c.description}`),
    '',
    'A pergunta toca DIRETAMENTE no assunto de algum desses itens?',
    '- Se sim, responda com o id dele em "pistaRevelada".',
    '- Se a pergunta for genérica, de outro assunto, uma provocação ou só um cumprimento, responda null.',
    '- Na dúvida, responda null: o jogador pode perguntar de novo, com mais precisão.',
    ...(recent.length > 0 ? ['', 'CONVERSA RECENTE (para entender o contexto):', ...recent] : []),
  ].join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: input.question },
  ];
}

export const revealPromptV1: RevealPrompt<ReturnType<typeof revealSchema>> = {
  version: 'reveal-v1',
  buildMessages: buildRevealMessages,
  schema: revealSchema,
  pick: (result) => result.pistaRevelada,
};
