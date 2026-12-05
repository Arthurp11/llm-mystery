/** Regras do jogo, decididas pelo game design (ver README). */
export const INVESTIGATION_RULES = {
  /** Pistas mínimas descobertas para poder acusar alguém. */
  minCluesToAccuse: 2,
  /** Perguntas disponíveis antes do Ragnarök chegar. */
  maxInterrogations: 15,
  /** Limite de tamanho de pergunta: controla custo de tokens e dificulta prompt injection. */
  maxQuestionLength: 500,
} as const;

export const GAME_TITLE = 'Ragnarök Files';
