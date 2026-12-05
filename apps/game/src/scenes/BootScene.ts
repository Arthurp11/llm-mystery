import { Scene, type GameObjects } from 'phaser';
import { HealthResponseSchema } from '@mystery/contracts';

/**
 * Cena inicial: mostra o título e testa a conexão com a API.
 * Na Fase 2 vira o carregamento de assets e dá lugar ao salão de Asgard.
 */
export class BootScene extends Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, height / 2 - 30, 'Ragnarök Files', {
        fontFamily: 'Georgia, serif',
        fontSize: '48px',
        color: '#e8d9a8',
      })
      .setOrigin(0.5);

    const status = this.add
      .text(width / 2, height / 2 + 30, 'Consultando as runas (API)...', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#8899aa',
      })
      .setOrigin(0.5);

    void this.checkApi(status);
  }

  private async checkApi(status: GameObjects.Text): Promise<void> {
    // Depois de um await, a cena pode ter sido trocada e o texto destruído.
    // Só atualizamos se o objeto ainda estiver ativo.
    const show = (text: string) => {
      if (status.active) status.setText(text);
    };

    let body: unknown;
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      body = await res.json();
    } catch {
      // Falha de rede ou de HTTP: a API não está respondendo.
      show('API offline. Rode: pnpm --filter @mystery/api dev');
      return;
    }

    // A API respondeu; agora conferimos se o formato bate com o contrato.
    // safeParse não lança erro: devolve { success, data } ou { success, error }.
    const result = HealthResponseSchema.safeParse(body);
    if (!result.success) {
      console.error('Contrato /health violado:', result.error.issues);
      show('API respondeu em formato inesperado (veja o console)');
      return;
    }

    show(`API online: ${result.data.game} v${result.data.version}`);
  }
}
