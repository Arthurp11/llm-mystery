import type { SuspectDialogueInput } from '@mystery/application';
import type { LlmMessage } from '../llm-client.js';

/**
 * Uma VERSÃO do prompt dos suspeitos. Cada versão mora no próprio arquivo e
 * nunca é editada depois de publicada: mudou o texto, nasce outra versão.
 * Assim dá para comparar versões (Fase 7, com o juiz) e saber qual gerou cada resposta.
 */
export interface SuspectPrompt {
  readonly version: string;
  /** Monta a conversa enviada ao LLM: instruções (system) + histórico + pergunta nova. */
  build(input: SuspectDialogueInput, historyWindow: number): LlmMessage[];
}

/**
 * Junta o system prompt com o histórico e a pergunta nova.
 *
 * O LLM não lembra de nada entre chamadas: TUDO que ele precisa saber vai aqui,
 * a cada pergunta. Por isso o histórico tem janela (`historyWindow`): só as
 * últimas trocas, para não estourar a janela de contexto nem deixar a resposta lenta.
 */
export function withHistory(
  system: string,
  input: SuspectDialogueInput,
  historyWindow: number,
): LlmMessage[] {
  const history = input.history.slice(-historyWindow).flatMap((turn): LlmMessage[] => [
    { role: 'user', content: turn.question },
    { role: 'assistant', content: turn.answer },
  ]);
  return [
    { role: 'system', content: system },
    ...history,
    { role: 'user', content: input.question },
  ];
}
