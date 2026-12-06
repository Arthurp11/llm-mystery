import { Scene } from 'phaser';
import { DEFAULT_CASE_ID, type GameContext } from '../game-context.js';
import { createThemeTextures, loadThemeSheets } from '../pixel/textures.js';
import { GameSession } from '../state/game-session.js';
import { getTheme } from '../themes/index.js';
import { errorMessage } from '../ui/error-messages.js';

/**
 * Cena inicial: inicia a investigação na API, descobre o TEMA do caso,
 * baixa as folhas de sprites desse tema, monta as texturas e mostra a introdução.
 */
export class BootScene extends Scene {
  constructor(private readonly ctx: GameContext) {
    super('Boot');
  }

  create(): void {
    void this.boot();
  }

  private async boot(): Promise<void> {
    const { api, ui } = this.ctx;
    ui.showHud(false);
    ui.showLoading('Consultando as runas...');

    const started = await api.start(DEFAULT_CASE_ID);
    if (!started.ok) {
      ui.showError(errorMessage(started.error), () => this.scene.restart());
      return;
    }

    const theme = getTheme(started.data.themeId);
    if (!theme) {
      // A investigação já foi criada na API; ao tentar de novo, outra é criada.
      // (A antiga fica só na memória do servidor, sem efeito para o jogador.)
      ui.showError(`O tema "${started.data.themeId}" não existe neste jogo.`, () =>
        this.scene.restart(),
      );
      return;
    }

    this.ctx.session = new GameSession(started.data);
    // Só agora sabemos o tema: baixamos as folhas dele e montamos as texturas.
    ui.showLoading(`Carregando ${theme.name}...`);
    try {
      await loadThemeSheets(this, theme);
    } catch {
      ui.showError('Não foi possível carregar as imagens do jogo.', () => this.scene.restart());
      return;
    }
    createThemeTextures(this, theme);

    ui.showIntro(
      {
        title: started.data.caseTitle,
        victim: started.data.victim,
        summary: started.data.summary,
        maxQuestions: started.data.maxQuestions,
        minClues: started.data.minCluesToAccuse,
      },
      () => this.scene.start('Hall'),
    );
  }
}
