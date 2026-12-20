import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, COLORS, FONT } from '../core/config.js';
import { bus } from '../core/eventBus.js';

// HUD + touch controls. Runs on top of GameScene and never moves with the camera.
export default class UIScene extends Phaser.Scene {
  constructor() {
    super('UI');
  }

  create() {
    this.state = this.registry.get('playerState');
    this.gfx = this.add.graphics();

    this.levelText = this.add.text(20, 14, '', {
      fontFamily: FONT, fontSize: '18px', color: COLORS.text, fontStyle: 'bold',
    });
    this.hpText = this.barLabel(20, 40);
    this.mpText = this.barLabel(20, 62);
    this.stText = this.barLabel(20, 84);

    this.hint = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 70, '', {
        fontFamily: FONT, fontSize: '20px', color: '#ffd76a',
        backgroundColor: '#000000aa', padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.createNotification();
    this.createTouchControls();

    if (!this.isTouch) {
      this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT - 16, 'WASD move   SHIFT run   SPACE / J attack   E use', {
          fontFamily: FONT, fontSize: '14px', color: COLORS.textDim,
        })
        .setOrigin(0.5);
    }

    this.notifyHandler = (msg) => this.showNotification(msg);
    bus.on('notify', this.notifyHandler);
    this.events.once('shutdown', () => bus.off('notify', this.notifyHandler));
  }

  barLabel(x, y) {
    return this.add.text(x + 8, y - 1, '', {
      fontFamily: FONT, fontSize: '12px', color: '#ffffff',
    });
  }

  // --- Notification panel (System messages) ---
  createNotification() {
    this.notifBg = this.add.graphics().setAlpha(0);
    this.notifText = this.add
      .text(GAME_WIDTH / 2, 130, '', {
        fontFamily: FONT, fontSize: '20px', color: COLORS.system, align: 'center',
      })
      .setOrigin(0.5)
      .setAlpha(0);
  }

  showNotification(msg) {
    this.notifText.setText(msg);
    const w = this.notifText.width + 50;
    const h = this.notifText.height + 30;
    this.notifBg.clear();
    this.notifBg.fillStyle(COLORS.panel, 0.85).fillRoundedRect(GAME_WIDTH / 2 - w / 2, 130 - h / 2, w, h, 8);
    this.notifBg.lineStyle(2, COLORS.panelBorder, 0.9).strokeRoundedRect(GAME_WIDTH / 2 - w / 2, 130 - h / 2, w, h, 8);
    this.tweens.killTweensOf([this.notifBg, this.notifText]);
    this.notifBg.setAlpha(1);
    this.notifText.setAlpha(1);
    this.tweens.add({
      targets: [this.notifBg, this.notifText],
      alpha: 0, delay: 3500, duration: 700,
    });
  }

  // --- Touch controls (only shown on touch devices) ---
  createTouchControls() {
    this.isTouch = this.sys.game.device.input.touch;
    this.stick = { pointerId: null, baseX: 0, baseY: 0, x: 0, y: 0, active: false };
    if (!this.isTouch) return;

    // ATTACK is big and sits where the right thumb rests
    this.makeRoundButton(GAME_WIDTH - 95, GAME_HEIGHT - 105, 'ATK', 'touchAttack', false, 55, 0x5a1a2a);
    this.makeRoundButton(GAME_WIDTH - 205, GAME_HEIGHT - 55, 'RUN', 'touchSprint', true, 38);
    this.makeRoundButton(GAME_WIDTH - 205, GAME_HEIGHT - 150, 'USE', 'touchInteract', false, 34);

    this.input.on('pointerdown', (ptr) => {
      if (this.stick.active || ptr.x > GAME_WIDTH * 0.5) return;
      this.stick = { pointerId: ptr.id, baseX: ptr.x, baseY: ptr.y, x: ptr.x, y: ptr.y, active: true };
    });
    this.input.on('pointermove', (ptr) => {
      if (this.stick.active && ptr.id === this.stick.pointerId) {
        this.stick.x = ptr.x;
        this.stick.y = ptr.y;
      }
    });
    const release = (ptr) => {
      if (this.stick.active && ptr.id === this.stick.pointerId) {
        this.stick.active = false;
        this.registry.set('touchMove', { x: 0, y: 0 });
      }
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
  }

  makeRoundButton(x, y, label, registryKey, hold, radius = 40, fill = 0x1a1a3d) {
    const c = this.add.circle(x, y, radius, fill, 0.75).setStrokeStyle(2, COLORS.panelBorder).setInteractive();
    this.add.text(x, y, label, {
      fontFamily: FONT, fontSize: radius > 45 ? '22px' : '16px', color: COLORS.text, fontStyle: 'bold',
    }).setOrigin(0.5);
    c.on('pointerdown', () => {
      this.registry.set(registryKey, true);
      c.setAlpha(0.6);
    });
    const up = () => {
      c.setAlpha(1);
      if (hold) this.registry.set(registryKey, false);
    };
    c.on('pointerup', up);
    c.on('pointerout', up);
    return c;
  }

  // --- Drawing ---
  drawBar(x, y, w, h, ratio, color) {
    const g = this.gfx;
    g.fillStyle(0x000000, 0.6).fillRect(x, y, w, h);
    g.fillStyle(color, 1).fillRect(x, y, w * Phaser.Math.Clamp(ratio, 0, 1), h);
    g.lineStyle(1, COLORS.panelBorder, 0.7).strokeRect(x, y, w, h);
  }

  update() {
    const s = this.state;
    const g = this.gfx;
    g.clear();

    // Panel behind the bars
    g.fillStyle(COLORS.panel, 0.55).fillRoundedRect(10, 8, 240, 112, 8);

    this.levelText.setText(`Lv ${s.level}   EXP ${Math.floor(s.xp)} / ${s.xpToNext}`);
    this.drawBar(20, 40, 220, 16, s.hp / s.maxHp, COLORS.hp);
    this.drawBar(20, 62, 220, 16, s.mp / s.maxMp, COLORS.mp);
    this.drawBar(20, 84, 220, 16, s.stamina / s.maxStamina, COLORS.stamina);
    this.drawBar(20, 106, 220, 6, s.xp / s.xpToNext, COLORS.xp);
    this.hpText.setText(`HP ${Math.ceil(s.hp)} / ${s.maxHp}`);
    this.mpText.setText(`MP ${Math.ceil(s.mp)} / ${s.maxMp}`);
    this.stText.setText(`STA ${Math.ceil(s.stamina)} / ${s.maxStamina}`);

    // Interaction hint
    this.hint.setVisible(s.canInteract);
    if (s.canInteract) this.hint.setText(this.isTouch ? 'Tap USE' : 'Press E');

    // Virtual joystick
    if (this.isTouch && this.stick.active) {
      const maxR = 60;
      let dx = this.stick.x - this.stick.baseX;
      let dy = this.stick.y - this.stick.baseY;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      const dead = 8;
      this.registry.set('touchMove', d < dead ? { x: 0, y: 0 } : { x: dx / maxR, y: dy / maxR });
      g.fillStyle(0xffffff, 0.12).fillCircle(this.stick.baseX, this.stick.baseY, maxR);
      g.lineStyle(2, COLORS.panelBorder, 0.6).strokeCircle(this.stick.baseX, this.stick.baseY, maxR);
      g.fillStyle(0xffffff, 0.45).fillCircle(this.stick.baseX + dx, this.stick.baseY + dy, 24);
    }
  }
}
