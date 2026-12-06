import type { Sampling } from './llm-client.js';
import { partialStringField } from './partial-json.js';

/** Criatividade da fala dos NPCs: personalidade sem delírio. */
export const NPC_TEMPERATURE = 0.7;

/**
 * Tetos de tokens. Uma fala de 1 a 3 frases tem ~40-90 tokens (mais ~15 do JSON);
 * a classificação, ~20. Os tetos têm folga e só cortam uma geração em loop.
 */
export const SPEECH_MAX_TOKENS = 300;
export const CLASSIFIER_MAX_TOKENS = 100;

/** Quantas trocas anteriores (pergunta + resposta) entram no prompt. */
export const NPC_HISTORY_WINDOW = 6;

/**
 * Amostragem recomendada pela equipe do Qwen 3 para o modo SEM "pensamento".
 *
 * Testamos também `presence_penalty` contra a repetição e NÃO adotamos:
 * a penalidade só olha os tokens da resposta atual, não as respostas anteriores
 * do histórico (de onde vinha a cópia), e em valores altos deforma palavras.
 * Detalhes em docs/LIMITACOES.md.
 */
export const NPC_SAMPLING: Sampling = { topP: 0.8, topK: 20 };

/**
 * Converte "JSON parcial" em "pedaços novos de um campo de texto".
 * O modelo gera `{"fala":"Eu`, depois `{"fala":"Eu estava`... e nós repassamos
 * só o que é novo em cada passo: "Eu", " estava", ...
 */
export function fieldDeltas(
  field: string,
  onDelta: (delta: string) => void,
): (jsonSoFar: string) => void {
  let sent = 0;
  return (jsonSoFar) => {
    const text = partialStringField(jsonSoFar, field).trimStart();
    if (text.length > sent) {
      onDelta(text.slice(sent));
      sent = text.length;
    }
  };
}
