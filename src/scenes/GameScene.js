import Phaser from 'phaser';
import { WORLD } from '../core/config.js';
import { loadSave, newSave, writeSave } from '../core/saveManager.js';
import { bus } from '../core/eventBus.js';
import { fitCircleBody, setSpriteHeight } from '../core/util.js';
import { PLAYER_BASE } from '../core/config.js';
import {
  COMBAT, applyLevelStats, calcPlayerDamage, calcDamageTaken,
} from '../systems/stats.js';
import { ENEMIES } from '../data/enemies.js';
import Enemy from '../entities/Enemy.js';

// The world. Milestone 2: movement + real-time combat.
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
    this.enemies = [];

    // --- World ---
    this.physics.world.setBounds(0, 0, WORLD.width, WORLD.height);
    const fw = this.textures.get('floor').getSourceImage().width;
    const tileTarget = fw >= 512 ? 256 : fw; // big art tiles are shown at 256px
    this.add
      .tileSprite(0, 0, WORLD.width, WORLD.height, 'floor')
      .setOrigin(0)
      .setTileScale(tileTarget / fw)
      .setDepth(-100000);

    // Obstacles: fixed pseudo-random layout so the map is the same every run
    this.pillars = this.physics.add.staticGroup();
    const rand = new Phaser.Math.RandomDataGenerator(['divine']);
    const cx = WORLD.width / 2, cy = WORLD.height / 2;
    for (let i = 0; i < 40; i++) {
      const x = rand.between(100, WORLD.width - 100);
      const y = rand.between(100, WORLD.height - 100);
      if (Phaser.Math.Distance.Between(x, y, cx, cy) < 220) continue; // keep spawn clear
      this.pillars.create(x, y, 'pillar').setDepth(y);
    }

    // Interactable shrine near the spawn
    this.shrine = this.physics.add.staticImage(cx + 160, cy - 60, 'shrine').setDepth(cy - 60);
    this.tweens.add({ targets: this.shrine, alpha: 0.6, duration: 900, yoyo: true, repeat: -1 });
    this.shrineUses = 0;

    // --- Player ---
    this.playerShadow = this.add.image(p.x, p.y, 'shadow').setAlpha(0.5);
    this.player = this.physics.add.sprite(p.x, p.y, 'player');
    setSpriteHeight(this.player, 84);
    fitCircleBody(this.player, 16);
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.pillars);

    // Shared state read by the UI
    this.state = {
      level: p.level,
      xp: p.xp,
      hp: p.hp,
      mp: p.mp,
      maxMp: PLAYER_BASE.maxMp,
      stamina: p.stamina,
      maxStamina: PLAYER_BASE.maxStamina,
      canInteract: false,
      dead: false,
    };
    applyLevelStats(this.state);
    if (this.state.hp <= 0 || this.state.hp > this.state.maxHp) this.state.hp = this.state.maxHp;
    this.registry.set('playerState', this.state);
    this.registry.set('touchMove', { x: 0, y: 0 });
    this.registry.set('touchSprint', false);
    this.registry.set('touchInteract', false);
    this.registry.set('touchAttack', false);

    // --- Enemies ---
    this.enemyGroup = this.physics.add.group();
    const spots = [];
    while (spots.length < 8) {
      const x = rand.between(150, WORLD.width - 150);
      const y = rand.between(150, WORLD.height - 150);
      if (Phaser.Math.Distance.Between(x, y, cx, cy) < 420) continue;
      spots.push([x, y]);
    }
    spots.forEach(([x, y]) => {
      const e = new Enemy(this, x, y, ENEMIES.rift_crawler);
      this.enemies.push(e);
      this.enemyGroup.add(e.sprite);
    });
    this.physics.add.collider(this.enemyGroup, this.pillars);
    this.physics.add.collider(this.enemyGroup, this.enemyGroup);
    this.physics.add.collider(this.player, this.enemyGroup);

    // Overlay graphics for enemy health bars
    this.barGfx = this.add.graphics().setDepth(1e6);

    // --- Camera ---
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    // --- Keyboard ---
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys('W,A,S,D,E,J,SPACE,SHIFT,ESC');
    this.sprintLockedOut = false;
    this.lastSprintAt = 0;
    this.facing = new Phaser.Math.Vector2(1, 0);
    this.nextAttackAt = 0;
    this.invulnUntil = 0;
    this.lastDamageAt = -99999;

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
      bus.emit(
        'notify',
        '[ SYSTEM ]\nThe System has chosen you.\nRift Crawlers lurk nearby. Time your attacks:\nthey flash red before they lunge.',
      );
    }
  }

  save() {
    if (!this.player || !this.player.active) return;
    const s = this.state;
    this.saveData.player = {
      x: this.player.x, y: this.player.y,
      level: s.level, xp: s.xp, hp: s.dead ? s.maxHp : s.hp, mp: s.mp, stamina: s.stamina,
    };
    writeSave(this.saveData);
  }

  // ---------- Combat ----------

  floatText(x, y, text, color = '#ffffff', size = 22) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'Trebuchet MS, Verdana, sans-serif', fontSize: `${size}px`,
        color, stroke: '#000000', strokeThickness: 4, fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setDepth(1e6 + 1);
    this.tweens.add({
      targets: t, y: y - 40, alpha: 0, duration: 800, ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  nearestEnemy(range) {
    let best = null, bestD = range;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.sprite.x, e.sprite.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  tryAttack(time) {
    const s = this.state;
    if (s.dead || time < this.nextAttackAt) return;
    if (s.stamina < COMBAT.attackStaminaCost) {
      this.floatText(this.player.x, this.player.y - 60, 'No stamina', '#4fd18b', 16);
      this.nextAttackAt = time + 300;
      return;
    }
    s.stamina -= COMBAT.attackStaminaCost;
    this.lastSprintAt = time; // attacking pauses stamina regen briefly
    this.nextAttackAt = time + COMBAT.attackCooldown;

    // Aim: snap to the nearest enemy if one is close, otherwise swing the way we face
    const target = this.nearestEnemy(COMBAT.autoAimRange);
    const aim = target
      ? Math.atan2(target.sprite.y - this.player.y, target.sprite.x - this.player.x)
      : Math.atan2(this.facing.y, this.facing.x);
    this.facing.set(Math.cos(aim), Math.sin(aim));
    this.player.setFlipX(Math.cos(aim) < 0);

    this.drawSlash(aim);

    // Hit everything inside the arc
    let hitAny = false;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.sprite.x - this.player.x;
      const dy = e.sprite.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > COMBAT.attackRange + e.def.bodyRadius) continue;
      const diff = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - aim));
      if (dist > 40 && diff > COMBAT.attackHalfArc) continue;

      const { amount, crit } = calcPlayerDamage(s, e.def);
      e.takeHit(amount, this.player.x, this.player.y, time);
      this.floatText(
        e.sprite.x, e.sprite.y - e.height * 0.55,
        crit ? `${amount}!` : `${amount}`, crit ? '#ffd76a' : '#ffffff', crit ? 30 : 22,
      );
      hitAny = true;
    }
    if (hitAny) this.cameras.main.shake(70, 0.003);
  }

  drawSlash(aim) {
    const g = this.add.graphics().setDepth(1e6 - 1);
    const px = this.player.x, py = this.player.y;
    g.lineStyle(10, 0xbfe0ff, 0.9);
    g.beginPath();
    g.arc(px, py, COMBAT.attackRange * 0.8, aim - COMBAT.attackHalfArc, aim + COMBAT.attackHalfArc);
    g.strokePath();
    g.lineStyle(4, 0xffffff, 1);
    g.beginPath();
    g.arc(px, py, COMBAT.attackRange * 0.8, aim - COMBAT.attackHalfArc * 0.8, aim + COMBAT.attackHalfArc * 0.8);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
  }

  // Called by enemies when they land a hit
  damagePlayer(raw, source) {
    const s = this.state;
    const now = this.time.now;
    if (s.dead || now < this.invulnUntil) return;

    const dmg = calcDamageTaken(s, raw);
    s.hp = Math.max(0, s.hp - dmg);
    this.invulnUntil = now + COMBAT.invulnMs;
    this.lastDamageAt = now;

    this.floatText(this.player.x, this.player.y - 60, `-${dmg}`, '#ff5566', 26);
    this.cameras.main.shake(150, 0.007);
    this.player.setTintFill(0xff4455);
    this.time.delayedCall(110, () => this.player.active && this.player.clearTint());
    this.tweens.add({
      targets: this.player, alpha: 0.45, duration: 90, yoyo: true, repeat: 3,
      onComplete: () => this.player.active && !s.dead && this.player.setAlpha(1),
    });

    // Knockback away from the attacker
    const a = Math.atan2(this.player.y - source.y, this.player.x - source.x);
    this.knockUntil = now + 140;
    this.player.setVelocity(Math.cos(a) * 330, Math.sin(a) * 330);

    if (s.hp <= 0) this.defeat();
  }

  defeat() {
    const s = this.state;
    s.dead = true;
    this.player.setVelocity(0, 0);
    this.tweens.killTweensOf(this.player);
    this.player.setAlpha(0.4);
    const loss = Math.floor(s.xp * COMBAT.defeatXpLossPct);
    bus.emit(
      'notify',
      `[ SYSTEM ]\nYou have been defeated.\nPenalty: -${loss} EXP\nReturning to the start...`,
    );
    this.time.delayedCall(2200, () => {
      s.xp -= loss;
      s.hp = s.maxHp;
      s.stamina = s.maxStamina;
      s.dead = false;
      this.player.setPosition(WORLD.width / 2, WORLD.height / 2);
      this.player.setAlpha(1);
      this.invulnUntil = this.time.now + 1500; // brief safety after respawn
      this.lastDamageAt = this.time.now;
      this.save();
    });
  }

  onEnemyKilled(enemy) {
    const s = this.state;
    s.xp += enemy.def.xp;
    this.floatText(enemy.sprite.x, enemy.sprite.y - 70, `+${enemy.def.xp} EXP`, '#e0b84a', 18);
    this.enemies = this.enemies.filter((e) => e !== enemy);

    let leveled = false;
    while (s.xp >= s.xpToNext) {
      s.xp -= s.xpToNext;
      s.level += 1;
      applyLevelStats(s);
      s.hp = s.maxHp; // full heal on level-up
      leveled = true;
    }
    if (leveled) {
      bus.emit(
        'notify',
        `[ SYSTEM ]\nLEVEL UP!  Lv ${s.level}\nHP ${s.maxHp}   STR ${s.strength}   VIT ${s.vitality}`,
      );
      this.floatText(this.player.x, this.player.y - 80, 'LEVEL UP!', '#7fd0ff', 30);
    }
    this.save();
  }

  // ---------- Main loop ----------

  update(time, delta) {
    const dt = delta / 1000;
    const s = this.state;

    // --- Read input (keyboard + touch) ---
    let ix = 0, iy = 0;
    if (!s.dead) {
      if (this.cursors.left.isDown || this.keys.A.isDown) ix -= 1;
      if (this.cursors.right.isDown || this.keys.D.isDown) ix += 1;
      if (this.cursors.up.isDown || this.keys.W.isDown) iy -= 1;
      if (this.cursors.down.isDown || this.keys.S.isDown) iy += 1;
      const tm = this.registry.get('touchMove');
      if (tm && (tm.x || tm.y)) { ix = tm.x; iy = tm.y; }
    }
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

    // --- Movement (skipped briefly while being knocked back) ---
    if (!s.dead && !(this.knockUntil && time < this.knockUntil)) {
      const speed = sprinting ? PLAYER_BASE.sprintSpeed : PLAYER_BASE.walkSpeed;
      this.player.setVelocity(ix * speed, iy * speed);
    }
    if (moving) {
      this.facing.set(ix, iy).normalize();
      if (Math.abs(ix) > 0.15) this.player.setFlipX(ix < 0);
      this.player.setAngle(Math.sin(time / 90) * 4); // little walk wobble
    } else {
      this.player.setAngle(0);
    }

    // --- Attack ---
    const attackPressed =
      Phaser.Input.Keyboard.JustDown(this.keys.SPACE) ||
      Phaser.Input.Keyboard.JustDown(this.keys.J) ||
      this.registry.get('touchAttack');
    this.registry.set('touchAttack', false);
    if (attackPressed) this.tryAttack(time);

    // --- Out-of-combat HP regeneration ---
    if (!s.dead && s.hp < s.maxHp && time - this.lastDamageAt > COMBAT.regenDelayMs) {
      s.hp = Math.min(s.maxHp, s.hp + COMBAT.regenPerSec * dt);
    }

    // --- Enemies ---
    for (const e of this.enemies) e.update(time, this.player, s.dead);

    // --- Player visuals: depth sorting + shadow ---
    this.player.setDepth(this.player.y + this.player.displayHeight * 0.4);
    this.playerShadow.setPosition(this.player.x, this.player.y + this.player.displayHeight * 0.38);
    this.playerShadow.setDepth(this.player.y - 1);

    // --- Enemy health bars ---
    const g = this.barGfx;
    g.clear();
    for (const e of this.enemies) {
      if (e.dead || e.hp >= e.maxHp) continue;
      const w = 50, x = e.sprite.x - w / 2, y = e.sprite.y - e.height * 0.62;
      g.fillStyle(0x000000, 0.7).fillRect(x - 1, y - 1, w + 2, 8);
      g.fillStyle(0xd9435a, 1).fillRect(x, y, w * (e.hp / e.maxHp), 6);
    }

    // --- Interaction ---
    const dist = Phaser.Math.Distance.Between(
      this.player.x, this.player.y, this.shrine.x, this.shrine.y,
    );
    s.canInteract = dist < 80 && !s.dead;
    const pressed =
      Phaser.Input.Keyboard.JustDown(this.keys.E) || this.registry.get('touchInteract');
    this.registry.set('touchInteract', false);
    if (pressed && s.canInteract) this.interactShrine();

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
