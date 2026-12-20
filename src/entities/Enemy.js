import Phaser from 'phaser';
import { bus } from '../core/eventBus.js';
import { fitCircleBody, setSpriteHeight } from '../core/util.js';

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

    this.shadow = scene.add.image(x, y, 'shadow').setAlpha(0.45);
    this.sprite = scene.physics.add.sprite(x, y, 'enemy');
    setSpriteHeight(this.sprite, def.displayHeight);
    fitCircleBody(this.sprite, def.bodyRadius);
    this.sprite.setCollideWorldBounds(true);

    this.state = 'idle';
    this.stateUntil = 0;
    this.wanderUntil = 0;
    this.cooldownUntil = 0;
    this.hitDone = false;
    this.lockDir = new Phaser.Math.Vector2(1, 0);
  }

  get height() {
    return this.sprite.displayHeight;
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
      if (Math.abs(s.body.velocity.x) > 10) s.setFlipX(s.body.velocity.x < 0);
    } else if (this.state !== 'lunge') {
      s.setFlipX(dx < 0);
    }

    this.shadow.setPosition(s.x, s.y + this.height * 0.38);
    this.shadow.setDepth(s.y - 1);
    s.setDepth(s.y + this.height * 0.4);
  }

  startWindup(time, dx, dy, dist) {
    this.state = 'windup';
    this.stateUntil = time + this.def.windup;
    this.lockDir.set(dx / dist, dy / dist);
    this.sprite.setTint(0xff6677);
    this.scene.floatText(this.sprite.x, this.sprite.y - this.height * 0.6, '!', '#ff5566', 30);
  }

  startLunge(time) {
    this.state = 'lunge';
    this.stateUntil = time + this.def.lunge;
    this.hitDone = false;
    this.sprite.clearTint();
    this.sprite.setVelocity(this.lockDir.x * this.def.lungeSpeed, this.lockDir.y * this.def.lungeSpeed);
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
    s.setTintFill(0xffffff);
    this.scene.time.delayedCall(90, () => {
      if (!this.dead) s.clearTint();
    });
  }

  die() {
    this.dead = true;
    const s = this.sprite;
    s.body.enable = false;
    s.clearTint();
    bus.emit('enemy-killed', this.def.id);
    this.scene.onEnemyKilled(this);
    this.scene.tweens.add({
      targets: [s, this.shadow],
      alpha: 0,
      duration: 350,
      onComplete: () => {
        s.destroy();
        this.shadow.destroy();
      },
    });
  }
}
