import type { ApiClient } from './api/api-client.js';
import type { GameSession } from './state/game-session.js';
import type { GameUi } from './ui/game-ui.js';

/**
 * Dependências compartilhadas pelas cenas, criadas UMA vez no main.ts e
 * passadas pelo construtor de cada cena (injeção de dependência no front).
 */
export class GameContext {
  /** A partida atual. Nula até o BootScene iniciar uma investigação. */
  session: GameSession | null = null;

  constructor(
    readonly api: ApiClient,
    readonly ui: GameUi,
  ) {}

  requireSession(): GameSession {
    if (!this.session) throw new Error('Nenhuma investigação em andamento.');
    return this.session;
  }
}

/** Caso jogado por padrão. Quando houver mais casos, vira uma tela de escolha. */
export const DEFAULT_CASE_ID = 'death-of-baldr';
