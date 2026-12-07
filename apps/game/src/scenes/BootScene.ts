import { Scene } from 'phaser';
import type { StartInvestigationResponse } from '@mystery/contracts';
import type { GameContext } from '../game-context.js';
import { getCaseMap, missingFromMap, type CaseMap } from '../maps/index.js';
import { createThemeTextures, loadThemeSheets } from '../pixel/textures.js';
import { GameSession } from '../state/game-session.js';
import { getTheme } from '../themes/index.js';
import type { Theme } from '../themes/theme.js';
import { errorMessage } from '../ui/error-messages.js';

/**
 * Cena inicial: pede uma partida à API (que sorteia o caso), acha o MAPA do
 * caso e o TEMA da arte, baixa as folhas de sprites, monta as texturas e
 * mostra a introdução do caso sorteado.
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

    // "Jogar de novo" volta para cá com a partida anterior ainda no contexto:
    // pedimos para a API não repetir aquele caso no sorteio.
    const started = await api.start({
      caseId: this.ctx.forcedCaseId ?? undefined,
      avoidCaseId: this.ctx.lastCaseId ?? undefined,
    });
    if (!started.ok) {
      ui.showError(errorMessage(started.error), () => this.scene.restart());
      return;
    }
    this.ctx.lastCaseId = started.data.caseId;

    // A investigação já foi criada na API; se algo abaixo falhar, tentar de novo
    // cria outra. (A antiga fica só na memória do servidor, sem efeito no jogo.)
    const stage = findStage(started.data);
    if ('problem' in stage) {
      ui.showError(stage.problem, () => this.scene.restart());
      return;
    }
    const { theme, caseMap } = stage;

    this.ctx.session = new GameSession(started.data);
    // Só agora sabemos o tema: baixamos as folhas dele e montamos as texturas.
    ui.showLoading(`Carregando ${caseMap.place}...`);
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

/** Acha a arte (tema) e a planta (mapa) do caso que a API abriu, ou explica o que falta. */
function findStage(
  start: StartInvestigationResponse,
): { theme: Theme; caseMap: CaseMap } | { problem: string } {
  const theme = getTheme(start.themeId);
  if (!theme) return { problem: `O tema "${start.themeId}" não existe neste jogo.` };
  const caseMap = getCaseMap(start.caseId);
  if (!caseMap) return { problem: `O caso "${start.caseId}" ainda não tem mapa neste jogo.` };
  const missing = missingFromMap(caseMap, theme, start);
  if (missing.length > 0) {
    return {
      problem: `O mapa de "${start.caseId}" está incompleto. Falta: ${missing.join('; ')}.`,
    };
  }
  return { theme, caseMap };
}
