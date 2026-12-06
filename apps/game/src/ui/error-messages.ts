/**
 * Códigos de erro (estáveis, vindos da API ou do cliente) → mensagens para o jogador.
 * Traduzir é papel da APRESENTAÇÃO: a API só diz o que aconteceu.
 */
const MESSAGES: Record<string, string> = {
  // Regras do jogo
  NO_QUESTIONS_LEFT: 'Suas perguntas acabaram. O Ragnarök se aproxima: é hora de acusar.',
  REPEATED_QUESTION: 'Você já fez essa pergunta a este suspeito.',
  EMPTY_QUESTION: 'Escreva uma pergunta.',
  QUESTION_TOO_LONG: 'Pergunta longa demais. Seja mais direta, völva.',
  EMPTY_REASONING: 'Explique o seu raciocínio antes de acusar.',
  INVESTIGATION_CLOSED: 'Esta investigação já terminou.',
  CLUE_NOT_EXAMINABLE: 'Não há nada para examinar aqui.',
  UNKNOWN_SUSPECT: 'Este suspeito não faz parte do caso.',
  UNKNOWN_CLUE: 'Esta pista não faz parte do caso.',
  // Técnicos
  CONFLICT: 'Calma! Sua ação anterior ainda estava sendo processada. Tente de novo.',
  INVESTIGATION_NOT_FOUND: 'A investigação não foi encontrada (o servidor pode ter reiniciado).',
  CASE_NOT_FOUND: 'O caso não foi encontrado.',
  INVALID_REQUEST: 'Pedido inválido.',
  SERVER_ERROR: 'O servidor encontrou um erro. Tente de novo em instantes.',
  NETWORK_ERROR: 'Não foi possível falar com o servidor. Ele está rodando?',
  INVALID_RESPONSE: 'O servidor respondeu algo inesperado.',
};

/** Regras do caso que algumas mensagens citam (vêm da API, nunca fixas no front). */
export interface RuleContext {
  readonly minCluesToAccuse: number;
}

export function errorMessage(code: string, rules?: RuleContext): string {
  if (code === 'NOT_ENOUGH_CLUES') {
    return rules
      ? `Você precisa de pelo menos ${rules.minCluesToAccuse} pistas antes de acusar alguém.`
      : 'Você precisa de mais pistas antes de acusar alguém.';
  }
  return MESSAGES[code] ?? `Algo deu errado (${code}).`;
}
