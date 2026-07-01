import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { Boot } from './scenes/Boot';
import { Preloader } from './scenes/Preloader';
import { BellCurveScene } from './scenes/BellCurveScene';
import { SplitBarScene } from './scenes/SplitBarScene';
import { ScoreScene } from './scenes/ScoreScene';
import { StreakScene } from './scenes/StreakScene';

export const phaserConfig: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#0b0f19',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 800,
    height: 500,
  },
  scene: [
    Boot,
    Preloader,
    BellCurveScene,
    SplitBarScene,
    ScoreScene,
    StreakScene
  ],
};

export let phaserGame: Game | null = null;

export function initPhaser(): Game {
  if (!phaserGame) {
    phaserGame = new Game(phaserConfig);
  }
  return phaserGame;
}

export function stopAllPhaserScenes() {
  if (phaserGame) {
    if (phaserGame.scene.getScene('BellCurveScene')) phaserGame.scene.stop('BellCurveScene');
    if (phaserGame.scene.getScene('SplitBarScene')) phaserGame.scene.stop('SplitBarScene');
    if (phaserGame.scene.getScene('ScoreScene')) phaserGame.scene.stop('ScoreScene');
    if (phaserGame.scene.getScene('StreakScene')) phaserGame.scene.stop('StreakScene');
  }
}

export function destroyPhaser() {
  if (phaserGame) {
    phaserGame.destroy(true);
    phaserGame = null;
  }
}
