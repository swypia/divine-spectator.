import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, COLORS, FONT } from '../core/config.js';
import { hasSave, deleteSave } from '../core/saveManager.js';

// Main menu. Only buttons that really work are shown.
export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    const cx = GAME_WIDTH / 2;
    this.add
      .text(cx, 120, 'DIVINE SPECTATOR', {
        fontFamily: FONT, fontSize: '54px', color: COLORS.text, fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.add
      .text(cx, 175, '[ The Gods are watching ]', {
        fontFamily: FONT, fontSize: '20px', color: COLORS.system,
      })
      .setOrigin(0.5);

    let y = 290;
    if (hasSave()) {
      this.makeButton(cx, y, 'CONTINUE', () => this.scene.start('Game', { continueGame: true }));
      y += 70;
    }

    this.newGameBtn = this.makeButton(cx, y, 'NEW GAME', () => this.onNewGame());
    this.confirming = false;

    this.add
      .text(cx, GAME_HEIGHT - 30, 'Milestone 1: technical foundation', {
        fontFamily: FONT, fontSize: '14px', color: COLORS.textDim,
      })
      .setOrigin(0.5);
  }

  onNewGame() {
    // If a save exists, ask for a second tap so progress isn't erased by accident.
    if (hasSave() && !this.confirming) {
      this.confirming = true;
      this.newGameBtn.setText('TAP AGAIN: ERASES YOUR SAVE');
      this.time.delayedCall(3000, () => {
        this.confirming = false;
        if (this.newGameBtn && this.newGameBtn.active) this.newGameBtn.setText('NEW GAME');
      });
      return;
    }
    deleteSave();
    this.scene.start('Game', { continueGame: false });
  }

  makeButton(x, y, label, onClick) {
    const btn = this.add
      .text(x, y, label, {
        fontFamily: FONT, fontSize: '28px', color: COLORS.text,
        backgroundColor: '#1a1a3d', padding: { x: 30, y: 12 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => btn.setStyle({ backgroundColor: '#2c3a7a' }));
    btn.on('pointerout', () => btn.setStyle({ backgroundColor: '#1a1a3d' }));
    btn.on('pointerup', onClick);
    return btn;
  }
}
