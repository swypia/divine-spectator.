import Phaser from 'phaser';

// Loads the real art from public/art/ (player.png, enemy.png, floor.png).
// If a file is missing, it draws a simple placeholder for that one instead,
// so the game always runs while you add art piece by piece.
export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    this.add
      .text(this.scale.width / 2, this.scale.height / 2, 'Loading...', {
        fontFamily: 'sans-serif', fontSize: '24px', color: '#8a93c9',
      })
      .setOrigin(0.5);

    this.load.setPath('art/');
    this.load.image('player', 'player.png');
    this.load.image('enemy', 'enemy.png');
    this.load.image('floor', 'floor.png');
    this.load.on('loaderror', (file) => console.warn(`Art missing: ${file.key} (using placeholder)`));
  }

  create() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    const missing = (key) => !this.textures.exists(key);

    if (missing('player')) {
      g.fillStyle(0x2a3a7a, 1).fillCircle(32, 32, 28);
      g.fillStyle(0x9fc2ff, 1).fillCircle(32, 32, 20);
      g.fillStyle(0xffffff, 1).fillCircle(24, 24, 5);
      g.generateTexture('player', 64, 64);
      g.clear();
    }

    if (missing('enemy')) {
      g.fillStyle(0x3b1d5a, 1).fillCircle(32, 36, 26);
      g.fillStyle(0x6a35a8, 1).fillCircle(32, 34, 20);
      g.fillStyle(0xff4fd8, 1).fillCircle(24, 30, 4).fillCircle(40, 30, 4);
      g.generateTexture('enemy', 64, 64);
      g.clear();
    }

    if (missing('floor')) {
      g.fillStyle(0x15152b, 1).fillRect(0, 0, 64, 64);
      g.lineStyle(1, 0x24244a, 1).strokeRect(0.5, 0.5, 63, 63);
      g.fillStyle(0x1b1b38, 1).fillRect(8, 8, 6, 6).fillRect(44, 40, 8, 8);
      g.generateTexture('floor', 64, 64);
      g.clear();
    }

    // These are always drawn in code (no art file for them yet)
    g.fillStyle(0x3a3a63, 1).fillRect(0, 0, 48, 48);
    g.lineStyle(2, 0x6f8cff, 0.8).strokeRect(1, 1, 46, 46);
    g.fillStyle(0x4a4a7a, 1).fillRect(6, 6, 36, 36);
    g.generateTexture('pillar', 48, 48);
    g.clear();

    g.fillStyle(0x7a5a1a, 1).fillCircle(24, 24, 22);
    g.fillStyle(0xffd76a, 1).fillCircle(24, 24, 14);
    g.fillStyle(0xfff3c4, 1).fillCircle(24, 24, 6);
    g.generateTexture('shrine', 48, 48);
    g.clear();

    // Soft ground shadow shared by all characters
    g.fillStyle(0x000000, 1).fillEllipse(32, 12, 60, 20);
    g.generateTexture('shadow', 64, 24);
    g.destroy();

    this.scene.start('Menu');
  }
}
