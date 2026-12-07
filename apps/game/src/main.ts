import { AUTO, Game } from 'phaser';
import { ApiClient } from './api/api-client.js';
import { GameContext } from './game-context.js';
import { BootScene } from './scenes/BootScene.js';
import { HallScene } from './scenes/HallScene.js';
import { GameUi } from './ui/game-ui.js';
import './ui/ui.css';

/**
 * Ponto de entrada (o "composition root" do front-end).
 * Cria as dependências uma vez e entrega às cenas pelo construtor.
 */
const uiRoot = document.getElementById('ui');
if (!uiRoot) throw new Error('Elemento #ui não encontrado no index.html');

// `?caso=<id>` na URL fixa o caso (útil para desenhar um mapa); sem ele, a API sorteia.
// `|| null`: `?caso=` vazio vale como "sem caso" (sorteio), não como id inválido.
const forcedCaseId = new URLSearchParams(window.location.search).get('caso')?.trim() || null;

const ctx = new GameContext(new ApiClient('/api'), new GameUi(uiRoot), forcedCaseId);

new Game({
  type: AUTO, // WebGL se disponível, senão Canvas
  parent: 'game',
  // Canvas na resolução da TELA (960x576). O zoom 3x fica na câmera (HallScene),
  // não aqui: assim o boneco anda em passos de 1/3 de pixel da arte, liso,
  // em vez de "pular" 1 pixel inteiro (3px na tela) de vez em quando.
  width: 960,
  height: 576,
  pixelArt: true, // sem suavização: pixels nítidos
  roundPixels: true,
  backgroundColor: '#0b0f1a',
  // fixedStep: false = a física avança junto com cada quadro desenhado.
  // Com passo fixo de 60 Hz numa tela de 120 Hz, alguns quadros não andam
  // e outros andam dobrado: é o "engasgo" (judder).
  physics: { default: 'arcade', arcade: { debug: false, fixedStep: false } },
  scene: [new BootScene(ctx), new HallScene(ctx)],
});
