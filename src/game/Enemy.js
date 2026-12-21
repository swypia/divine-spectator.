import * as THREE from 'three';
import { bus } from '../core/eventBus.js';
import { lerpAngle } from '../core/util.js';
import { createEnemyActor } from '../art/actors.js';

// A monster with a small state machine:
//   idle -> chase -> windup (warning!) -> lunge -> recover (open to attack) -> chase
// Getting hit during windup interrupts it ("stagger"), so timing your attacks matters.
// Position is (x, z) on the ground in metres; vx/vz is its velocity.
export default class Enemy {
  constructor(game, x, z, def) {
    this.game = game;
    this.def = def;
    this.x = x;
    this.z = z;
    this.r = def.bodyRadius;
    this.vx = 0;
    this.vz = 0;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.dead = false;
    this.yaw = Math.random() * Math.PI * 2;

    this.state = 'idle';
    this.stateUntil = 0;
    this.wanderUntil = 0;
    this.cooldownUntil = 0;
    this.hitDone = false;
    this.lockDir = new THREE.Vector2(0, 1);
    this.bar = null;

    this.actor = createEnemyActor(def);
    game.scene.add(this.actor.root);
    this.actor.root.position.set(x, 0, z);
  }

  update(time, dt, player, playerDead) {
    if (this.dead) return;
    const d = this.def;
    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const dist = Math.max(0.001, Math.hypot(dx, dz));

    switch (this.state) {
      case 'idle':
        if (time > this.wanderUntil) {
          this.wanderUntil = time + 1200 + Math.random() * 1600;
          if (Math.random() < 0.5) {
            this.vx = this.vz = 0;
          } else {
            const a = Math.random() * Math.PI * 2;
            this.vx = Math.cos(a) * 0.9;
            this.vz = Math.sin(a) * 0.9;
          }
        }
        if (!playerDead && dist < d.aggroRange) this.state = 'chase';
        break;

      case 'chase':
        if (playerDead || dist > d.leashRange) {
          this.state = 'idle';
          this.vx = this.vz = 0;
          break;
        }
        if (dist < d.attackRange && time >= this.cooldownUntil) {
          this.startWindup(time, dx, dz, dist);
          break;
        }
        this.vx = (dx / dist) * d.speed;
        this.vz = (dz / dist) * d.speed;
        break;

      case 'windup':
        this.vx = this.vz = 0;
        this.actor.setTint(0xff3355, 0.5 + 0.4 * Math.sin(time / 40));
        if (time >= this.stateUntil) this.startLunge(time);
        break;

      case 'lunge':
        if (!this.hitDone && dist < d.hitRadius) {
          this.hitDone = true;
          this.game.damagePlayer(d.damage, this.x, this.z);
        }
        if (time >= this.stateUntil) {
          this.vx = this.vz = 0;
          this.state = 'recover';
          this.stateUntil = time + d.recover;
        }
        break;

      case 'recover':
        this.vx = this.vz = 0;
        if (time >= this.stateUntil) {
          this.state = 'chase';
          this.cooldownUntil = time + 300;
        }
        break;

      case 'stagger': {
        const f = Math.exp(-9 * dt);
        this.vx *= f;
        this.vz *= f;
        if (time >= this.stateUntil) {
          this.vx = this.vz = 0;
          this.state = 'chase';
        }
        break;
      }
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Facing: toward the player when aware of them, otherwise where it walks
    let target = this.yaw;
    if (this.state === 'idle') {
      if (Math.hypot(this.vx, this.vz) > 0.2) target = Math.atan2(this.vx, this.vz);
    } else if (this.state === 'lunge') {
      target = Math.atan2(this.lockDir.x, this.lockDir.y);
    } else if (this.state !== 'stagger') {
      target = Math.atan2(dx, dz);
    }
    this.yaw = lerpAngle(this.yaw, target, 1 - Math.exp(-14 * dt));
  }

  // Called by the game after collisions are resolved
  syncVisual(dt) {
    const moving = Math.hypot(this.vx, this.vz) > 0.3;
    const map = {
      idle: moving ? 'walk' : 'idle',
      chase: 'run',
      windup: 'windup',
      lunge: 'attack',
      recover: 'recover',
      stagger: 'hit',
    };
    this.actor.setState(map[this.state] || 'idle');
    this.actor.update(dt);
    this.actor.root.position.set(this.x, 0, this.z);
    this.actor.root.rotation.y = this.yaw;
  }

  startWindup(time, dx, dz, dist) {
    this.state = 'windup';
    this.stateUntil = time + this.def.windup;
    this.lockDir.set(dx / dist, dz / dist);
    this.game.floatAt(this.x, this.def.height + 0.5, this.z, '!', '#ff5566', 30);
  }

  startLunge(time) {
    this.state = 'lunge';
    this.stateUntil = time + this.def.lunge;
    this.hitDone = false;
    this.actor.setTint(null);
    this.vx = this.lockDir.x * this.def.lungeSpeed;
    this.vz = this.lockDir.y * this.def.lungeSpeed;
    this.actor.setState('attack', { restart: true, duration: (this.def.lunge + 250) / 1000 });
  }

  takeHit(amount, fromX, fromZ, time) {
    if (this.dead) return;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.die();
      return;
    }
    // A hit interrupts whatever it was doing and knocks it back
    this.state = 'stagger';
    this.stateUntil = time + 170;
    const a = Math.atan2(this.z - fromZ, this.x - fromX);
    this.vx = Math.cos(a) * 4.6;
    this.vz = Math.sin(a) * 4.6;
    this.actor.setState('hit', { restart: true });
    this.actor.setTint(0xffffff, 0.9);
    this.game.after(90, () => !this.dead && this.actor.setTint(null));
    this.showBar();
  }

  showBar() {
    if (!this.bar) this.bar = this.game.hud.makeBar();
    this.bar.set(this.hp / this.maxHp);
  }

  die() {
    this.dead = true;
    this.vx = this.vz = 0;
    if (this.bar) {
      this.bar.remove();
      this.bar = null;
    }
    this.actor.setTint(null);
    this.actor.setState('death', { restart: true });
    bus.emit('enemy-killed', this.def.id);
    this.game.onEnemyKilled(this);
  }
}
