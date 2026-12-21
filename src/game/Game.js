import * as THREE from 'three';
import { WORLD, PLAYER_BASE, CAMERA, ATTACK_ANIM_MS } from '../core/config.js';
import { loadSave, newSave, writeSave } from '../core/saveManager.js';
import { bus } from '../core/eventBus.js';
import { lerpAngle } from '../core/util.js';
import {
  COMBAT, applyLevelStats, calcPlayerDamage, calcDamageTaken,
} from '../systems/stats.js';
import { ENEMIES } from '../data/enemies.js';
import { createHeroActor } from '../art/actors.js';
import { buildWorld, rng } from './world.js';
import { pushOut, separate, clampToWorld } from './physics.js';
import Enemy from './Enemy.js';

// The game itself: the 3D scene, the Albion-style camera, movement and combat.
// Coordinates: x = east, z = south (toward the camera), y = up. Units are metres.
export class Game {
  constructor(canvas, input, hud) {
    this.input = input;
    this.hud = hud;
    this.running = false;
    this.onExit = null;
    this.time = 0; // game time in ms
    this.tmpV = new THREE.Vector3();
    this.camTarget = new THREE.Vector3();

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.5, 140);

    window.addEventListener('resize', () => this.resize());
    this.resize();
    bus.on('notify', (msg) => this.hud.notify(msg));
    this.frame = this.frame.bind(this);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // On tall (portrait) screens, pull the camera back so the view isn't too narrow
    this.distScale = this.camera.aspect >= 1.5 ? 1 : Math.min(1.6, 1.5 / this.camera.aspect);
  }

  // ---------- Setup ----------

  start(continueGame) {
    this.stop();
    const save = (continueGame && loadSave()) || newSave();
    const p = save.player;
    this.saveData = save;
    this.time = 0;
    this.timers = [];
    this.effects = [];
    this.enemies = [];
    this.dying = [];

    // Scene, atmosphere, lights
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07060d);
    this.scene.fog = new THREE.FogExp2(0x07060d, 0.016);
    this.scene.add(new THREE.HemisphereLight(0x8fa0ff, 0x1a1030, 1.15));
    this.sun = new THREE.DirectionalLight(0xfff0dd, 2.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 60;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);

    this.world = buildWorld(this.scene);

    // Player
    this.player = { x: p.x, z: p.z, r: PLAYER_BASE.radius, kx: 0, kz: 0 };
    this.hero = createHeroActor();
    this.scene.add(this.hero.root);
    this.yaw = 0;
    this.face = new THREE.Vector2(0, 1); // x, z direction the hero faces

    this.state = {
      level: p.level, xp: p.xp, hp: p.hp, mp: p.mp, maxMp: PLAYER_BASE.maxMp,
      stamina: p.stamina, maxStamina: PLAYER_BASE.maxStamina,
      canInteract: false, dead: false,
    };
    applyLevelStats(this.state);
    if (this.state.hp <= 0 || this.state.hp > this.state.maxHp) this.state.hp = this.state.maxHp;

    this.sprintLockedOut = false;
    this.lastSprintAt = 0;
    this.nextAttackAt = 0;
    this.attackEndAt = 0;
    this.hitEndAt = 0;
    this.invulnUntil = 0;
    this.knockUntil = 0;
    this.lastDamageAt = -99999;
    this.shakeAmt = 0;
    this.shrineUses = 0;
    this.nextSaveAt = 5000;

    // Enemies: spread around the arena, away from the spawn and from pillars
    const random = rng(99);
    let tries = 0;
    while (this.enemies.length < 8 && tries++ < 400) {
      const x = (random() * 2 - 1) * (WORLD.half - 4);
      const z = (random() * 2 - 1) * (WORLD.half - 4);
      if (Math.hypot(x, z) < 15) continue;
      if (this.world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < 2)) continue;
      if (this.enemies.some((e) => Math.hypot(e.x - x, e.z - z) < 6)) continue;
      this.enemies.push(new Enemy(this, x, z, ENEMIES.rift_crawler));
    }

    this.camTarget.set(p.x, 0.9, p.z);
    this.input.reset();
    this.hud.clearFloaters();

    this.onHidden = () => { if (document.hidden) this.save(); };
    document.addEventListener('visibilitychange', this.onHidden);

    if (!continueGame) {
      bus.emit(
        'notify',
        '[ SYSTEM ]\nThe System has chosen you.\nRift Crawlers lurk nearby. Time your attacks:\nthey glow red before they lunge.',
      );
    }

    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.save();
    document.removeEventListener('visibilitychange', this.onHidden);
    this.hud.clearFloaters();
    this.scene = null;
    this.renderer.clear();
  }

  save() {
    if (!this.player || !this.state) return;
    const s = this.state;
    this.saveData.player = {
      x: this.player.x, z: this.player.z,
      level: s.level, xp: s.xp, hp: s.dead ? s.maxHp : s.hp, mp: s.mp, stamina: s.stamina,
    };
    writeSave(this.saveData);
  }

  // Run `fn` after `ms` of game time
  after(ms, fn) {
    this.timers.push({ at: this.time + ms, fn });
  }

  // ---------- Helpers ----------

  toScreen(x, y, z) {
    this.tmpV.set(x, y, z).project(this.camera);
    return {
      x: (this.tmpV.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this.tmpV.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  floatAt(x, y, z, text, color, size) {
    const p = this.toScreen(x, y, z);
    this.hud.floatText(p.x, p.y, text, color, size);
  }

  nearestEnemy(range) {
    let best = null, bestD = range;
    for (const e of this.enemies) {
      const d = Math.hypot(this.player.x - e.x, this.player.z - e.z);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  // ---------- Combat ----------

  tryAttack() {
    const s = this.state, t = this.time, p = this.player;
    if (s.dead || t < this.nextAttackAt) return;
    if (s.stamina < COMBAT.attackStaminaCost) {
      this.floatAt(p.x, 2.2, p.z, 'No stamina', '#4fd18b', 16);
      this.nextAttackAt = t + 300;
      return;
    }
    s.stamina -= COMBAT.attackStaminaCost;
    this.lastSprintAt = t; // attacking pauses stamina regen briefly
    this.nextAttackAt = t + COMBAT.attackCooldown;
    this.attackEndAt = t + ATTACK_ANIM_MS;

    // Aim: snap to the nearest enemy if one is close, otherwise swing the way we face
    const target = this.nearestEnemy(COMBAT.autoAimRange);
    const aim = target
      ? Math.atan2(target.z - p.z, target.x - p.x)
      : Math.atan2(this.face.y, this.face.x);
    this.face.set(Math.cos(aim), Math.sin(aim));
    this.aimYaw = Math.atan2(Math.cos(aim), Math.sin(aim));
    this.hero.setState('attack', { restart: true, duration: ATTACK_ANIM_MS / 1000 });
    this.drawSlash(aim);

    // Hit everything inside the arc
    let hitAny = false;
    for (const e of [...this.enemies]) {
      const dx = e.x - p.x, dz = e.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > COMBAT.attackRange + e.r) continue;
      let diff = Math.atan2(dz, dx) - aim;
      diff = Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff)));
      if (dist > 0.8 && diff > COMBAT.attackHalfArc) continue;

      const { amount, crit } = calcPlayerDamage(s, e.def);
      e.takeHit(amount, p.x, p.z, t);
      this.floatAt(
        e.x, e.def.height + 0.4, e.z,
        crit ? `${amount}!` : `${amount}`, crit ? '#ffd76a' : '#ffffff', crit ? 30 : 22,
      );
      hitAny = true;
    }
    if (hitAny) this.shakeAmt = Math.max(this.shakeAmt, 0.05);
  }

  drawSlash(aim) {
    const arc = COMBAT.attackHalfArc, R = COMBAT.attackRange;
    // Ring segments lie flat on the ground; angle theta maps to world direction (cos, -sin)
    const geo = new THREE.RingGeometry(R * 0.5, R * 0.9, 28, 1, -aim - arc, arc * 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xbfe0ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(this.player.x, 0.9, this.player.z);
    this.scene.add(m);
    this.effects.push({ mesh: m, start: this.time, ms: 180 });
  }

  // Called by enemies when they land a hit
  damagePlayer(raw, srcX, srcZ) {
    const s = this.state, t = this.time, p = this.player;
    if (s.dead || t < this.invulnUntil) return;

    const dmg = calcDamageTaken(s, raw);
    s.hp = Math.max(0, s.hp - dmg);
    this.invulnUntil = t + COMBAT.invulnMs;
    this.hitEndAt = t + 250;
    this.lastDamageAt = t;

    this.floatAt(p.x, 2.3, p.z, `-${dmg}`, '#ff5566', 26);
    this.shakeAmt = 0.16;
    this.hero.setState('hit', { restart: true });
    this.hero.setTint(0xff4455, 0.9);
    this.after(120, () => this.hero.setTint(null));

    // Knockback away from the attacker
    const a = Math.atan2(p.z - srcZ, p.x - srcX);
    this.knockUntil = t + 140;
    p.kx = Math.cos(a) * 6.5;
    p.kz = Math.sin(a) * 6.5;

    if (s.hp <= 0) this.defeat();
  }

  defeat() {
    const s = this.state;
    s.dead = true;
    this.hero.setTint(null);
    const loss = Math.floor(s.xp * COMBAT.defeatXpLossPct);
    bus.emit(
      'notify',
      `[ SYSTEM ]\nYou have been defeated.\nPenalty: -${loss} EXP\nReturning to the start...`,
    );
    this.after(2200, () => {
      s.xp -= loss;
      s.hp = s.maxHp;
      s.stamina = s.maxStamina;
      s.dead = false;
      this.player.x = 0;
      this.player.z = 0;
      this.invulnUntil = this.time + 1500; // brief safety after respawn
      this.lastDamageAt = this.time;
      this.save();
    });
  }

  onEnemyKilled(enemy) {
    const s = this.state;
    s.xp += enemy.def.xp;
    this.floatAt(enemy.x, enemy.def.height + 0.9, enemy.z, `+${enemy.def.xp} EXP`, '#e0b84a', 18);
    this.enemies = this.enemies.filter((e) => e !== enemy);
    this.dying.push(enemy);
    this.after(1600, () => {
      this.scene.remove(enemy.actor.root);
      this.dying = this.dying.filter((e) => e !== enemy);
    });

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
      this.floatAt(this.player.x, 2.6, this.player.z, 'LEVEL UP!', '#7fd0ff', 30);
    }
    this.save();
  }

  interactShrine() {
    this.shrineUses++;
    const lines = [
      '[ SYSTEM ]\nA faint presence stirs in the shrine.\nSomething is watching you.',
      '[ SYSTEM ]\nThe shrine is silent now.\nBut the feeling of being watched remains.',
    ];
    bus.emit('notify', lines[Math.min(this.shrineUses - 1, lines.length - 1)]);
  }

  // ---------- Main loop ----------

  frame(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt * 1000;
    this.update(dt);
    if (this.running) this.renderer.render(this.scene, this.camera);
  }

  update(dt) {
    const s = this.state, t = this.time, p = this.player, inp = this.input;

    // Autosave every 5 seconds
    if (t >= this.nextSaveAt) {
      this.save();
      this.nextSaveAt = t + 5000;
    }

    // Timers and effects
    for (const tm of [...this.timers]) {
      if (t >= tm.at) {
        this.timers.splice(this.timers.indexOf(tm), 1);
        tm.fn();
      }
    }
    for (const fx of [...this.effects]) {
      const k = (t - fx.start) / fx.ms;
      if (k >= 1) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        fx.mesh.material.dispose();
        this.effects.splice(this.effects.indexOf(fx), 1);
      } else {
        fx.mesh.material.opacity = 0.9 * (1 - k);
      }
    }

    // --- Input ---
    let ix = 0, iz = 0;
    if (!s.dead) {
      const a = inp.axis();
      ix = a.x;
      iz = a.y;
    }
    let len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; len = 1; }
    const moving = len > 0.1;

    // --- Sprint & stamina ---
    const wantsSprint = inp.sprint && moving;
    if (s.stamina <= 0) this.sprintLockedOut = true;
    if (s.stamina >= PLAYER_BASE.sprintMinToStart) this.sprintLockedOut = false;
    const sprinting = wantsSprint && !this.sprintLockedOut;
    if (sprinting) {
      s.stamina = Math.max(0, s.stamina - PLAYER_BASE.sprintDrain * dt);
      this.lastSprintAt = t;
    } else if (t - this.lastSprintAt > PLAYER_BASE.staminaRegenDelay) {
      s.stamina = Math.min(s.maxStamina, s.stamina + PLAYER_BASE.staminaRegen * dt);
    }

    // --- Movement (knockback overrides input briefly) ---
    if (t < this.knockUntil) {
      p.x += p.kx * dt;
      p.z += p.kz * dt;
      const f = Math.exp(-9 * dt);
      p.kx *= f;
      p.kz *= f;
    } else if (!s.dead) {
      const speed = sprinting ? PLAYER_BASE.sprintSpeed : PLAYER_BASE.walkSpeed;
      p.x += ix * speed * dt;
      p.z += iz * speed * dt;
    }
    if (moving) this.face.set(ix, iz).normalize();

    // --- Attack ---
    if (inp.consumeAttack()) this.tryAttack();

    // --- Out-of-combat HP regeneration ---
    if (!s.dead && s.hp < s.maxHp && t - this.lastDamageAt > COMBAT.regenDelayMs) {
      s.hp = Math.min(s.maxHp, s.hp + COMBAT.regenPerSec * dt);
    }

    // --- Enemies ---
    for (const e of this.enemies) e.update(t, dt, p, s.dead);

    // --- Collisions ---
    const solids = this.world.obstacles;
    pushOut(p, solids);
    pushOut(p, this.enemies);
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      pushOut(a, solids);
      for (let j = i + 1; j < this.enemies.length; j++) separate(a, this.enemies[j]);
      clampToWorld(a, WORLD.half);
    }
    clampToWorld(p, WORLD.half);

    // --- Hero visuals ---
    const targetYaw = t < this.attackEndAt && this.aimYaw !== undefined
      ? this.aimYaw
      : Math.atan2(this.face.x, this.face.y);
    this.yaw = lerpAngle(this.yaw, targetYaw, 1 - Math.exp(-18 * dt));
    let st = 'idle';
    if (s.dead) st = 'death';
    else if (t < this.attackEndAt) st = 'attack';
    else if (t < this.hitEndAt) st = 'hit';
    else if (moving) st = sprinting ? 'run' : 'walk';
    this.hero.setState(st, { timeScale: st === 'run' ? 1.2 : 1 });
    this.hero.update(dt);
    this.hero.root.position.set(p.x, 0, p.z);
    this.hero.root.rotation.y = this.yaw;
    // blink while invulnerable after a hit
    this.hero.root.visible = !(!s.dead && t < this.invulnUntil && Math.floor(t / 90) % 2 === 0);

    for (const e of this.enemies) e.syncVisual(dt);
    for (const e of this.dying) e.actor.update(dt);

    // --- Shrine ---
    const sh = this.world.shrine;
    s.canInteract = Math.hypot(p.x - sh.x, p.z - sh.z) < 2.6 && !s.dead;
    if (inp.consumeInteract() && s.canInteract) this.interactShrine();
    this.world.update(t / 1000);

    // --- Camera: fixed Albion-style angle, smoothly following the hero ---
    this.camTarget.x += (p.x - this.camTarget.x) * (1 - Math.exp(-8 * dt));
    this.camTarget.z += (p.z - this.camTarget.z) * (1 - Math.exp(-8 * dt));
    const pitch = THREE.MathUtils.degToRad(CAMERA.pitchDeg);
    const dist = CAMERA.distance * this.distScale;
    this.shakeAmt *= Math.exp(-10 * dt);
    const sx = (Math.random() - 0.5) * this.shakeAmt;
    const sz = (Math.random() - 0.5) * this.shakeAmt;
    this.camera.position.set(
      this.camTarget.x + sx,
      this.camTarget.y + Math.sin(pitch) * dist,
      this.camTarget.z + Math.cos(pitch) * dist + sz,
    );
    this.camera.lookAt(this.camTarget.x, this.camTarget.y, this.camTarget.z);
    this.sun.position.set(this.camTarget.x + 9, 16, this.camTarget.z + 7);
    this.sun.target.position.set(this.camTarget.x, 0, this.camTarget.z);

    // --- HUD ---
    this.hud.update(s);
    this.hud.setHint(s.canInteract ? (inp.isTouch ? 'Tap USE' : 'Press E') : '');
    for (const e of this.enemies) {
      if (!e.bar) continue;
      const sp = this.toScreen(e.x, e.def.height + 0.35, e.z);
      e.bar.place(sp.x, sp.y);
    }

    // --- Back to menu ---
    if (inp.consumeEsc() && this.onExit) this.onExit();
  }
}
