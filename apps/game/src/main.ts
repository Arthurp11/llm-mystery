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

const ctx = new GameContext(new ApiClient('/api'), new GameUi(uiRoot));

new Game({
  type: AUTO, // WebGL se disponível, senão Canvas
  parent: 'game',
  // Resolução "real" de pixel art (20 x 12 tiles), ampliada 3x na tela.
  width: 320,
  height: 192,
  zoom: 3,
  pixelArt: true, // sem suavização: pixels nítidos
  roundPixels: true,
  backgroundColor: '#0b0f1a',
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [new BootScene(ctx), new HallScene(ctx)],
});
