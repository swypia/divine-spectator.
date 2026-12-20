import Phaser from 'phaser';
import { bus } from '../core/eventBus.js';
import { makeHitbox } from '../core/util.js';
import CrawlerRig from '../art/CrawlerRig.js';

// A monster with a small state machine:
//   idle -> chase -> windup (warning!) -> lunge -> recover (open to attack) -> chase
// Getting hit during windup interrupts it ("stagger"), so timing your attacks matters.
export default class Enemy {
  constructor(scene, x, y, def) {
    this.scene = scene;
    this.def = def;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.dead = false;
    this.height = def.displayHeight;

    this.shadow = scene.add.image(x, y, 'shadow').setScale(1.2, 1);
    this.sprite = makeHitbox(scene, x, y, def.bodyRadius); // invisible physics body
    this.rig = new CrawlerRig(scene, x, y); // the visible animated monster
    this.facing = 1;

    this.state = 'idle';
    this.stateUntil = 0;
    this.wanderUntil = 0;
    this.cooldownUntil = 0;
    this.hitDone = false;
    this.lockDir = new Phaser.Math.Vector2(1, 0);
  }

  update(time, player, playerDead) {
    if (this.dead) return;
    const s = this.sprite;
    const d = this.def;
    const dx = player.x - s.x;
    const dy = player.y - s.y;
    const dist = Math.max(0.001, Math.hypot(dx, dy));

    switch (this.state) {
      case 'idle':
        if (time > this.wanderUntil) {
          this.wanderUntil = time + Phaser.Math.Between(1200, 2800);
          if (Math.random() < 0.5) {
            s.setVelocity(0, 0);
          } else {
            const a = Math.random() * Math.PI * 2;
            s.setVelocity(Math.cos(a) * 40, Math.sin(a) * 40);
          }
        }
        if (!playerDead && dist < d.aggroRange) this.state = 'chase';
        break;

      case 'chase':
        if (playerDead || dist > d.leashRange) {
          this.state = 'idle';
          s.setVelocity(0, 0);
          break;
        }
        if (dist < d.attackRange && time >= this.cooldownUntil) {
          this.startWindup(time, dx, dy, dist);
          break;
        }
        s.setVelocity((dx / dist) * d.speed, (dy / dist) * d.speed);
        break;

      case 'windup':
        s.setVelocity(0, 0);
        if (time >= this.stateUntil) this.startLunge(time);
        break;

      case 'lunge':
        if (!this.hitDone && dist < d.hitRadius) {
          this.hitDone = true;
          this.scene.damagePlayer(d.damage, s);
        }
        if (time >= this.stateUntil) {
          s.setVelocity(0, 0);
          this.state = 'recover';
          this.stateUntil = time + d.recover;
        }
        break;

      case 'recover':
        s.setVelocity(0, 0);
        if (time >= this.stateUntil) {
          this.state = 'chase';
          this.cooldownUntil = time + 300;
        }
        break;

      case 'stagger':
        if (time >= this.stateUntil) {
          s.setVelocity(0, 0);
          this.state = 'chase';
        }
        break;
    }

    // Face the player when aware of them, otherwise face where we're moving
    if (this.state === 'idle') {
      if (Math.abs(s.body.velocity.x) > 10) this.facing = s.body.velocity.x < 0 ? -1 : 1;
    } else if (this.state !== 'lunge' && this.state !== 'stagger') {
      this.facing = dx < 0 ? -1 : 1;
    }

    // Windup pulses a warning glow
    if (this.state === 'windup') {
      this.rig.setGlow(0xff3355, 0.45 + 0.35 * Math.sin(time / 40));
    }

    const speed = Math.hypot(s.body.velocity.x, s.body.velocity.y);
    this.rig.update(time, this.state, speed, this.facing);
    this.rig.root.setPosition(s.x, s.y).setDepth(s.y);
    this.shadow.setPosition(s.x, s.y + 2).setDepth(s.y - 1);
  }

  startWindup(time, dx, dy, dist) {
    this.state = 'windup';
    this.stateUntil = time + this.def.windup;
    this.lockDir.set(dx / dist, dy / dist);
    this.scene.floatText(this.sprite.x, this.sprite.y - this.height - 10, '!', '#ff5566', 30);
  }

  startLunge(time) {
    this.state = 'lunge';
    this.stateUntil = time + this.def.lunge;
    this.hitDone = false;
    this.rig.setGlow(null);
    this.sprite.setVelocity(this.lockDir.x * this.def.lungeSpeed, this.lockDir.y * this.def.lungeSpeed);
    this.facing = this.lockDir.x < 0 ? -1 : 1;
  }

  takeHit(amount, fromX, fromY, time) {
    if (this.dead) return;
    this.hp -= amount;
    const s = this.sprite;
    if (this.hp <= 0) {
      this.die();
      return;
    }
    // Hit interrupts whatever it was doing and knocks it back
    this.state = 'stagger';
    this.stateUntil = time + 170;
    const a = Math.atan2(s.y - fromY, s.x - fromX);
    s.setVelocity(Math.cos(a) * 230, Math.sin(a) * 230);
    this.rig.flash(0xffffff, 90);
  }

  die() {
    this.dead = true;
    const s = this.sprite;
    s.body.enable = false;
    this.rig.setGlow(null);
    bus.emit('enemy-killed', this.def.id);
    this.scene.onEnemyKilled(this);
    this.scene.tweens.add({
      targets: [this.rig.root, this.shadow],
      alpha: 0,
      duration: 400,
      onComplete: () => {
        this.rig.root.destroy();
        this.shadow.destroy();
        s.destroy();
      },
    });
  }
}
