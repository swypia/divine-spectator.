import Phaser from 'phaser';
import { WORLD, PLAYER_BASE } from '../core/config.js';
import { loadSave, newSave, writeSave } from '../core/saveManager.js';
import { bus } from '../core/eventBus.js';

// The world. Milestone 1: movement, camera, one obstacle field, one interactable.
// The UI (bars, buttons) lives in UIScene and talks to this scene through
// the registry ("shared notebook") and the event bus.
export default class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    this.continueGame = !!(data && data.continueGame);
  }

  create() {
    const save = (this.continueGame && loadSave()) || newSave();
    const p = save.player;
    this.saveData = save;

    // --- World ---
    this.physics.world.setBounds(0, 0, WORLD.width, WORLD.height);
    this.add.tileSprite(0, 0, WORLD.width, WORLD.height, 'floor').setOrigin(0);

    // Obstacles: fixed pseudo-random layout so the map is the same every run
    this.pillars = this.physics.add.staticGroup();
    const rand = new Phaser.Math.RandomDataGenerator(['divine']);
    const cx = WORLD.width / 2, cy = WORLD.height / 2;
    for (let i = 0; i < 40; i++) {
      const x = rand.between(100, WORLD.width - 100);
      const y = rand.between(100, WORLD.height - 100);
      if (Phaser.Math.Distance.Between(x, y, cx, cy) < 220) continue; // keep spawn clear
      this.pillars.create(x, y, 'pillar');
    }

    // Interactable shrine near the spawn
    this.shrine = this.physics.add.staticImage(cx + 160, cy - 60, 'shrine');
    this.tweens.add({
      targets: this.shrine, alpha: 0.6, duration: 900, yoyo: true, repeat: -1,
    });
    this.shrineUses = 0;

    // --- Player ---
    this.player = this.physics.add.sprite(p.x, p.y, 'player');
    this.player.setCollideWorldBounds(true);
    this.player.body.setCircle(14, 2, 2);
    this.physics.add.collider(this.player, this.pillars);

    // Shared state read by the UI
    this.state = {
      level: p.level,
      xp: p.xp,
      xpToNext: PLAYER_BASE.xpToNext,
      hp: p.hp, maxHp: PLAYER_BASE.maxHp,
      mp: p.mp, maxMp: PLAYER_BASE.maxMp,
      stamina: p.stamina, maxStamina: PLAYER_BASE.maxStamina,
      canInteract: false,
    };
    this.registry.set('playerState', this.state);
    this.registry.set('touchMove', { x: 0, y: 0 });
    this.registry.set('touchSprint', false);
    this.registry.set('touchInteract', false);

    // --- Camera ---
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    // --- Keyboard ---
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys('W,A,S,D,E,SHIFT,ESC');
    this.sprintLockedOut = false;
    this.lastSprintAt = 0;

    // --- UI scene on top ---
    this.scene.launch('UI');

    // --- Saving ---
    this.time.addEvent({ delay: 5000, loop: true, callback: () => this.save() });
    this.onHidden = () => { if (document.hidden) this.save(); };
    document.addEventListener('visibilitychange', this.onHidden);
    this.events.once('shutdown', () => {
      document.removeEventListener('visibilitychange', this.onHidden);
      this.save();
      this.scene.stop('UI');
    });

    if (!this.continueGame) {
      bus.emit('notify', '[ SYSTEM ]\nThe System has chosen you.\nMove with WASD / stick. Hold SHIFT to sprint.');
    }
  }

  save() {
    if (!this.player || !this.player.active) return;
    const s = this.state;
    this.saveData.player = {
      x: this.player.x, y: this.player.y,
      level: s.level, xp: s.xp, hp: s.hp, mp: s.mp, stamina: s.stamina,
    };
    writeSave(this.saveData);
  }

  update(time, delta) {
    const dt = delta / 1000;
    const s = this.state;

    // --- Read input (keyboard + touch) ---
    let ix = 0, iy = 0;
    if (this.cursors.left.isDown || this.keys.A.isDown) ix -= 1;
    if (this.cursors.right.isDown || this.keys.D.isDown) ix += 1;
    if (this.cursors.up.isDown || this.keys.W.isDown) iy -= 1;
    if (this.cursors.down.isDown || this.keys.S.isDown) iy += 1;
    const tm = this.registry.get('touchMove');
    if (tm && (tm.x || tm.y)) { ix = tm.x; iy = tm.y; }

    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }
    const moving = len > 0.1;

    // --- Sprint & stamina ---
    const wantsSprint = (this.keys.SHIFT.isDown || this.registry.get('touchSprint')) && moving;
    if (s.stamina <= 0) this.sprintLockedOut = true;
    if (s.stamina >= PLAYER_BASE.sprintMinToStart) this.sprintLockedOut = false;
    const sprinting = wantsSprint && !this.sprintLockedOut;

    if (sprinting) {
      s.stamina = Math.max(0, s.stamina - PLAYER_BASE.sprintDrain * dt);
      this.lastSprintAt = time;
    } else if (time - this.lastSprintAt > PLAYER_BASE.staminaRegenDelay) {
      s.stamina = Math.min(s.maxStamina, s.stamina + PLAYER_BASE.staminaRegen * dt);
    }

    const speed = sprinting ? PLAYER_BASE.sprintSpeed : PLAYER_BASE.walkSpeed;
    this.player.setVelocity(ix * speed, iy * speed);

    // --- Interaction ---
    const dist = Phaser.Math.Distance.Between(
      this.player.x, this.player.y, this.shrine.x, this.shrine.y,
    );
    s.canInteract = dist < 70;
    const pressed =
      Phaser.Input.Keyboard.JustDown(this.keys.E) || this.registry.get('touchInteract');
    if (pressed && s.canInteract) {
      this.registry.set('touchInteract', false);
      this.interactShrine();
    }
    this.registry.set('touchInteract', false);

    // --- Back to menu ---
    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      this.scene.start('Menu');
    }
  }

  interactShrine() {
    this.shrineUses++;
    const lines = [
      '[ SYSTEM ]\nA faint presence stirs in the shrine.\nSomething is watching you.',
      '[ SYSTEM ]\nThe shrine is silent now.\nBut the feeling of being watched remains.',
    ];
    bus.emit('notify', lines[Math.min(this.shrineUses - 1, lines.length - 1)]);
  }
}
