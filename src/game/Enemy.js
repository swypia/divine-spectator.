import * as THREE from 'three';
import { bus } from '../core/eventBus.js';
import { lerpAngle } from '../core/util.js';
import { createEnemyActor } from '../art/actors.js';
import { lineClear } from './physics.js';

// A monster with a small state machine:
//   idle -> chase -> windup (warning!) -> lunge -> recover (open to attack) -> chase
// Getting hit during windup interrupts it ("stagger"), so timing your attacks matters.
// If it loses sight of you it walks back to where it started ("return").
// Position is (x, z) on the ground in metres; vx/vz is its velocity.
export default class Enemy {
  constructor(game, x, z, def) {
    this.game = game;
    this.def = def;
    this.x = x;
    this.z = z;
    this.homeX = x;
    this.homeZ = z;
    this.r = def.bodyRadius;
    this.vx = 0;
    this.vz = 0;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.dead = false;
    this.yaw = Math.random() * Math.PI * 2;
    this.humanoid = def.kind === 'humanoid';

    this.state = 'idle';
    this.stateUntil = 0;
    this.wanderUntil = 0;
    this.cooldownUntil = 0;
    this.lostSightAt = 0;
    this.noticedAnnounced = false;
    this.hitDone = false;
    this.lungeStart = 0;
    this.lockDir = new THREE.Vector2(0, 1);
    this.bar = null;
    this.near = true;

    this.actor = createEnemyActor(def);
    game.scene.add(this.actor.root);
    this.actor.root.position.set(x, 0, z);
    if (this.humanoid) this.actor.setSwordDrawn(true);
  }

  update(time, dt, player, playerDead) {
    if (this.dead) return;
    const d = this.def;
    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const dist = Math.max(0.001, Math.hypot(dx, dz));
    const grid = this.game.dungeon.grid;

    switch (this.state) {
      case 'idle':
        if (time > this.wanderUntil) {
          this.wanderUntil = time + 1400 + Math.random() * 2000;
          if (Math.random() < 0.55) {
            this.vx = this.vz = 0;
          } else {
            const a = Math.random() * Math.PI * 2;
            this.vx = Math.cos(a) * 0.8;
            this.vz = Math.sin(a) * 0.8;
          }
        }
        if (!playerDead && dist < d.aggroRange && lineClear(this.x, this.z, player.x, player.z, grid)) {
          this.state = 'chase';
          this.lostSightAt = 0;
          this.game.onEnemyAggro(this);
        }
        break;

      case 'chase': {
        if (playerDead || dist > d.leashRange) { this.giveUp(); break; }
        // lost line of sight for a couple of seconds: go home
        if (!lineClear(this.x, this.z, player.x, player.z, grid)) {
          if (!this.lostSightAt) this.lostSightAt = time;
          if (time - this.lostSightAt > 2200) { this.giveUp(); break; }
        } else {
          this.lostSightAt = 0;
        }
        if (dist < d.attackRange && time >= this.cooldownUntil && this.lostSightAt === 0) {
          this.startWindup(time, dx, dz, dist);
          break;
        }
        // keep a little distance once in range so humanoids don't stand on the player
        const stop = this.humanoid ? d.attackRange * 0.6 : 0.6;
        if (dist > stop) {
          this.vx = (dx / dist) * d.speed;
          this.vz = (dz / dist) * d.speed;
        } else {
          this.vx = this.vz = 0;
        }
        break;
      }

      case 'return': {
        const hx = this.homeX - this.x, hz = this.homeZ - this.z;
        const hd = Math.hypot(hx, hz);
        if (hd < 0.7) { this.state = 'idle'; this.vx = this.vz = 0; break; }
        this.vx = (hx / hd) * d.speed * 0.8;
        this.vz = (hz / hd) * d.speed * 0.8;
        if (!playerDead && dist < d.aggroRange * 0.7 && lineClear(this.x, this.z, player.x, player.z, grid)) {
          this.state = 'chase';
          this.lostSightAt = 0;
        }
        break;
      }

      case 'windup':
        this.vx = this.vz = 0;
        this.actor.setTint(0xff3355, 0.5 + 0.4 * Math.sin(time / 40));
        if (time >= this.stateUntil) this.startLunge(time);
        break;

      case 'lunge':
        if (!this.hitDone && time - this.lungeStart >= (d.hitDelay || 0) && dist < d.hitRadius) {
          this.hitDone = true;
          this.game.damagePlayer(d.damage, this.x, this.z, this);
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
    if (this.state === 'idle' || this.state === 'return') {
      if (Math.hypot(this.vx, this.vz) > 0.2) target = Math.atan2(this.vx, this.vz);
    } else if (this.state === 'lunge') {
      target = Math.atan2(this.lockDir.x, this.lockDir.y);
    } else if (this.state !== 'stagger') {
      target = Math.atan2(dx, dz);
    }
    this.yaw = lerpAngle(this.yaw, target, 1 - Math.exp(-14 * dt));
  }

  giveUp() {
    this.state = 'return';
    this.lostSightAt = 0;
    this.actor.setTint(null);
  }

  // Called by the game after collisions are resolved
  syncVisual(dt, near = true) {
    this.near = near;
    this.actor.root.visible = near;
    this.actor.root.position.set(this.x, 0, this.z);
    this.actor.root.rotation.y = this.yaw;
    if (!near) return; // far away and off-screen: skip the animation work
    const moving = Math.hypot(this.vx, this.vz) > 0.3;
    const chaseAnim = this.humanoid ? 'walk' : 'run';
    const map = {
      idle: moving ? 'walk' : 'idle',
      return: 'walk',
      chase: moving ? chaseAnim : 'idle',
      windup: 'windup',
      lunge: 'attack',
      recover: 'recover',
      stagger: 'hit',
    };
    this.actor.setState(map[this.state] || 'idle');
    this.actor.update(dt);
  }

  startWindup(time, dx, dz, dist) {
    this.state = 'windup';
    this.stateUntil = time + this.def.windup;
    this.lockDir.set(dx / dist, dz / dist);
    this.game.floatAt(this.x, this.def.height + 0.5, this.z, '!', '#ff5566', 30);
    if (this.humanoid) {
      // raise the sword and hold: it only reaches 35% of the swing clip during the warning
      this.actor.setState('windup', { restart: true, holdAt: 0.35, duration: this.def.windup / 1000 / 0.35 });
    } else {
      this.actor.setState('windup', { restart: true });
    }
    this.game.onEnemyWindup(this);
  }

  startLunge(time) {
    this.state = 'lunge';
    this.stateUntil = time + this.def.lunge;
    this.lungeStart = time;
    this.hitDone = false;
    this.actor.setTint(null);
    this.vx = this.lockDir.x * this.def.lungeSpeed;
    this.vz = this.lockDir.y * this.def.lungeSpeed;
    if (this.humanoid) {
      const remain = (this.def.lunge + 300) / 1000;
      this.actor.setState('attack', { restart: true, startAt: 0.35, duration: remain / 0.65 });
    } else {
      this.actor.setState('attack', { restart: true, duration: (this.def.lunge + 250) / 1000 });
    }
  }

  takeHit(amount, fromX, fromZ, time, knock = 4.6) {
    if (this.dead) return;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.die();
      return;
    }
    // A hit interrupts whatever it was doing and knocks it back
    if (this.state === 'idle' || this.state === 'return') this.game.onEnemyAggro(this);
    this.state = 'stagger';
    this.stateUntil = time + 190;
    this.lostSightAt = 0;
    const a = Math.atan2(this.z - fromZ, this.x - fromX);
    this.vx = Math.cos(a) * knock;
    this.vz = Math.sin(a) * knock;
    this.actor.setState('hit', { restart: true });
    this.actor.setTint(0xffffff, 0.9);
    this.game.after(90, () => !this.dead && this.actor.setTint(null));
    this.showBar();
  }

  showBar() {
    if (!this.bar) this.bar = this.game.hud.makeBar(this.def.name);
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
    this.actor.root.visible = true;
    this.actor.setState('death', { restart: true });
    bus.emit('enemy-killed', this.def.id);
    this.game.onEnemyKilled(this);
  }
}
