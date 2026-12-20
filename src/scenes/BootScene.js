import Phaser from 'phaser';

// Creates simple placeholder art in code, so the game needs no image files yet.
// Later we replace each texture key ('player', 'floor', ...) with real art
// and nothing else in the game has to change.
export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Player: blue-white orb with a direction-less soft outline
    g.fillStyle(0x2a3a7a, 1).fillCircle(16, 16, 15);
    g.fillStyle(0x9fc2ff, 1).fillCircle(16, 16, 11);
    g.fillStyle(0xffffff, 1).fillCircle(12, 12, 3);
    g.generateTexture('player', 32, 32);
    g.clear();

    // Floor tile: dark stone with faint grid lines
    g.fillStyle(0x15152b, 1).fillRect(0, 0, 64, 64);
    g.lineStyle(1, 0x24244a, 1).strokeRect(0.5, 0.5, 63, 63);
    g.fillStyle(0x1b1b38, 1).fillRect(8, 8, 6, 6).fillRect(44, 40, 8, 8);
    g.generateTexture('floor', 64, 64);
    g.clear();

    // Pillar: obstacle
    g.fillStyle(0x3a3a63, 1).fillRect(0, 0, 48, 48);
    g.lineStyle(2, 0x6f8cff, 0.8).strokeRect(1, 1, 46, 46);
    g.fillStyle(0x4a4a7a, 1).fillRect(6, 6, 36, 36);
    g.generateTexture('pillar', 48, 48);
    g.clear();

    // Shrine: something to interact with
    g.fillStyle(0x7a5a1a, 1).fillCircle(24, 24, 22);
    g.fillStyle(0xffd76a, 1).fillCircle(24, 24, 14);
    g.fillStyle(0xfff3c4, 1).fillCircle(24, 24, 6);
    g.generateTexture('shrine', 48, 48);
    g.clear();

    g.destroy();
    this.scene.start('Menu');
  }
}
