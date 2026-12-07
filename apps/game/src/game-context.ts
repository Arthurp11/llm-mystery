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
  /** Último caso sorteado (mesmo que o mapa dele tenha falhado): o próximo sorteio o evita. */
  lastCaseId: string | null = null;

  /**
   * @param forcedCaseId joga sempre este caso, em vez de sortear (para quem
   *   está desenhando um mapa: `?caso=death-of-baldr` na URL, ver main.ts).
   */
  constructor(
    readonly api: ApiClient,
    readonly ui: GameUi,
    readonly forcedCaseId: string | null = null,
  ) {}

  requireSession(): GameSession {
    if (!this.session) throw new Error('Nenhuma investigação em andamento.');
    return this.session;
  }
}
