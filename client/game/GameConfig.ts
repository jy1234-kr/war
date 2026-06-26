import Phaser from 'phaser';
import { MainScene } from './MainScene';

export const getGameConfig = (containerId: string): Phaser.Types.Core.GameConfig => {
  return {
    type: Phaser.AUTO,
    width: '100%',
    height: '100%',
    parent: containerId,
    backgroundColor: '#0b0f19', // 매우 어두운 슬레이트/네이비 톤
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 },
        debug: false
      }
    },
    scene: [MainScene],
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH
    }
  };
};
