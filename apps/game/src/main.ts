import { AUTO, Game } from 'phaser';
import { BootScene } from './scenes/BootScene.js';

/**
 * Ponto de entrada do jogo. O Phaser é só a camada de APRESENTAÇÃO:
 * nenhuma regra de mistério mora aqui, ela vem da API.
 */
new Game({
  type: AUTO, // usa WebGL se disponível, senão Canvas
  parent: 'game',
  width: 960,
  height: 540,
  backgroundColor: '#0b0f1a',
  scene: [BootScene],
});
