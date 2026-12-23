import * as THREE from 'three';
import { CAMERA, PLAYER_BASE, CELL } from '../core/config.js';
import { loadSave, newSave, writeSave } from '../core/saveManager.js';
import { bus } from '../core/eventBus.js';
import { lerpAngle } from '../core/util.js';
import { settings, currentQuality, onSettingChange } from '../core/settings.js';
import { audio } from '../core/audio.js';
import { Character } from '../systems/character.js';
import { Gods } from '../systems/gods.js';
import { rollLoot, isRare } from '../systems/loot.js';
import { ITEMS, RARITY } from '../data/items.js';
import { ENEMIES } from '../data/enemies.js';
import { createHeroActor } from '../art/actors.js';
import { glowTexture } from '../art/textures.js';
import { buildDungeon } from './dungeon.js';
import { PLAYER_SPAWN, SPAWNS, roomAt, isFloor } from './layout.js';
import { pushOut, pushOutGrid, separate, lineClear } from './physics.js';
import Enemy from './Enemy.js';

const ENEMY_ACTIVE_DIST = 30; // monsters farther than this are frozen and hidden (saves speed)

export class Game {
  constructor(canvas, input, hud) {
    this.canvas = canvas;
    this.input = input;
    this.hud = hud;
    this.mode = 'none'; // 'menu' (backdrop) | 'play' | 'none'
    this.paused = false;
    this.onExit = null;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.5, 140);
    this.scene = new THREE.Scene();

    this.world = false;
    this.timers = [];
    this.effects = [];
    this.pickups = [];
    this.enemies = [];
    this.unsubs = [];
    this.time = 0; // ms of game time (only advances while playing and not paused)
    this.clockSec = 0; // seconds, always advancing (animates the menu)
    this.last = performance.now();
    this.running = false;
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this.shake = 0;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    window.addEventListener('pagehide', () => this.save());
    onSettingChange(() => this.applySettings());
    this.resize();
  }

  // ---------------------------------------------------------------- setup

  ensureWorld() {
    if (this.world) return;
    this.dungeon = buildDungeon(this.scene);
    this.glow = glowTexture();
    this.world = true;
    this.applySettings();
  }

  applySettings() {
    const q = currentQuality();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (!this.world) return;
    const d = this.dungeon;
    d.setQuality(q);
    d.setParticles(settings.particles);
    const shadowsOn = settings.shadows && q.shadowMap > 0;
    d.setShadows(shadowsOn);
    if (shadowsOn && d.sun.shadow.mapSize.x !== q.shadowMap) {
      d.sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
      if (d.sun.shadow.map) { d.sun.shadow.map.dispose(); d.sun.shadow.map = null; }
    }
    if (!settings.fps) this.hud.setFps(null);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.aspect = w / h;
  }

  after(ms, fn) {
    this.timers.push({ at: this.time + ms, fn });
  }

  // ---------------------------------------------------------------- modes

  // Main-menu mode: the hero idles in the dungeon while the camera drifts around.
  showBackdrop() {
    this.ensureWorld();
    this.teardownPlay();
    this.mode = 'menu';
    this.menuHero = createHeroActor();
    this.menuHero.root.position.set(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
    this.menuHero.root.rotation.y = 0;
    this.menuHero.setSwordDrawn(false);
    this.scene.add(this.menuHero.root);
    this.startLoop();
  }

  start(continueGame) {
    this.ensureWorld();
    this.teardownPlay();
    const save = (continueGame && loadSave()) || newSave();
    this.saveData = save;
    this.char = new Character(save.character);
    this.gods = new Gods(save.godInterest);
    this.gods.setContext({ name: this.char.name });
    this.gods.resetTimers();

    const sp = save.player || {};
    const ok = Number.isFinite(sp.x) && Number.isFinite(sp.z) && isFloor(Math.floor(sp.x / CELL), Math.floor(sp.z / CELL));
    this.p = { x: ok ? sp.x : PLAYER_SPAWN.x, z: ok ? sp.z : PLAYER_SPAWN.z, r: PLAYER_BASE.radius };
    this.yaw = 0; // 0 = facing +z, toward the camera
    this.kx = 0;
    this.kz = 0;
    this.dead = false;
    this.sprintLocked = false;
    this.gait = 'walk';
    this.lastSprintAt = -9999;
    this.nextAttackAt = 0;
    this.attackEndAt = 0;
    this.attackState = 'slash';
    this.actionLockUntil = 0;
    this.hitUntil = 0;
    this.invulnUntil = 0;
    this.lastHurtAt = -99999;
    this.skillReadyAt = 0;
    this.shrineReadyAt = 0;
    this.punchAlt = false;
    this.streak = 0;
    this.lastKillAt = -99999;
    this.roomId = null;
    this.nearCheck = 0;
    this.potionCheck = 0;
    this.saveTimer = 0;
    this.time = 0;
    this.timers = [];

    this.hero = createHeroActor();
    this.hero.root.position.set(this.p.x, 0, this.p.z);
    this.scene.add(this.hero.root);
    this.syncSword();

    // enemies (the entrance hall is a safe room)
    for (const s of SPAWNS) {
      const def = ENEMIES[s.kind];
      if (def) this.enemies.push(new Enemy(this, s.x, s.z, def));
    }

    this.unsubs.push(
      bus.on('char-changed', () => this.gods.setContext({ name: this.char.name })),
      bus.on('equipped', () => { this.syncSword(); audio.play('equip'); }),
    );

    this.mode = 'play';
    this.camPos.set(this.p.x, 14, this.p.z + 11);
    this.cameraFollow(1, true);
    this.input.reset();
    this.hud.update(this.char);
    this.hud.setSword(this.char.drawn, !!this.char.equipment.weapon);
    this.hud.setLocation('Entrance Hall');
    this.gods.event('welcome');
    if (!continueGame) {
      this.hud.notify('[ SYSTEM ]\nThe System has chosen you, Hunter.\nPress S to open it. Press Q to draw your sword.');
    }
    audio.music(true);
    this.startLoop();
  }

  // Leave the play session (e.g. Back to Home). Saves unless told not to.
  stop(save = true) {
    if (this.mode === 'play' && save) this.save();
    this.teardownPlay();
    this.mode = 'none';
  }

  teardownPlay() {
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    if (this.hero) { this.scene.remove(this.hero.root); this.hero = null; }
    if (this.menuHero) { this.scene.remove(this.menuHero.root); this.menuHero = null; }
    for (const e of this.enemies) {
      this.scene.remove(e.actor.root);
      if (e.bar) e.bar.remove();
    }
    this.enemies = [];
    for (const p of this.pickups) this.scene.remove(p.group);
    this.pickups = [];
    for (const f of this.effects) this.removeEffect(f);
    this.effects = [];
    this.timers = [];
    this.char = null;
    this.hud.clearFloaters();
  }

  setPaused(on) {
    if (this.paused && !on) this.input.reset();
    this.paused = on;
    if (on) this.input.reset();
  }

  save() {
    if (this.mode !== 'play' || !this.char || !this.saveData) return;
    const d = this.saveData;
    d.player = { x: this.p.x, z: this.p.z };
    d.character = this.char.serialize();
    d.godInterest = { ...this.gods.interest };
    writeSave(d);
  }

  startLoop() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now) => {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      try {
        this.tick(dt);
      } catch (e) {
        console.error(e);
        if (!this.crashed) { this.crashed = true; setTimeout(() => { throw e; }); }
      }
    };
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- frame

  tick(dt) {
    this.clockSec += dt;
    if (this.mode === 'menu') this.updateMenu(dt);
    else if (this.mode === 'play' && !this.paused) this.updatePlay(dt);
    else if (this.mode === 'play') { /* paused: keep drawing the frozen scene */ }
    else if (this.mode === 'none') return;
    this.renderer.render(this.scene, this.camera);

    if (settings.fps) {
      this.fpsAcc += dt;
      this.fpsFrames++;
      if (this.fpsAcc >= 0.5) {
        this.hud.setFps(`${Math.round(this.fpsFrames / this.fpsAcc)} FPS`);
        this.fpsAcc = 0;
        this.fpsFrames = 0;
      }
    }
  }

  updateMenu(dt) {
    const t = this.clockSec;
    const h = this.menuHero;
    this.dungeon.update(t, dt, PLAYER_SPAWN.x, PLAYER_SPAWN.z);
    if (h) { h.setState('idle'); h.update(dt); }
    const az = Math.sin(t * 0.14) * 0.55;
    const R = 6.2;
    const cx = PLAYER_SPAWN.x, cz = PLAYER_SPAWN.z;
    // look a bit to the left of the hero so he appears on the right of the screen (menu text is on the left)
    const shift = this.aspect > 1.2 ? 1.9 : 0;
    const look = new THREE.Vector3(cx - Math.cos(az) * shift, 1.15, cz + Math.sin(az) * shift);
    this.camera.position.set(cx + Math.sin(az) * R, 2.3 + Math.sin(t * 0.2) * 0.2, cz + Math.cos(az) * R);
    this.camera.lookAt(look);
  }

  cameraFollow(k, snap = false) {
    // Albion-style: fixed angle, fixed distance, looking down at the hero from the south
    const pitch = THREE.MathUtils.degToRad(CAMERA.pitchDeg);
    const dist = CAMERA.distance * (this.aspect < 1.5 ? 1 + (1.5 - this.aspect) * 0.25 : 1);
    const tx = this.p.x, tz = this.p.z;
    const want = new THREE.Vector3(tx, Math.sin(pitch) * dist, tz + Math.cos(pitch) * dist);
    const look = new THREE.Vector3(tx, 0.9, tz);
    if (snap) { this.camPos.copy(want); this.camLook.copy(look); } else {
      this.camPos.lerp(want, k);
      this.camLook.lerp(look, k);
    }
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.001 && settings.shake) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
    this.camera.lookAt(this.camLook);
  }

  updatePlay(dt) {
    const c = this.char, st = c.stats, inp = this.input, p = this.p;
    this.time += dt * 1000;
    const t = this.time;

    // timers
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (t >= this.timers[i].at) {
        const fn = this.timers[i].fn;
        this.timers.splice(i, 1);
        fn();
      }
    }

    inp.consume('system');
    inp.consume('esc'); // handled by the UI layer

    // ---- player input ----
    const a = inp.axis();
    let ix = a.x, iz = a.y;
    const mag = Math.hypot(ix, iz);
    if (mag > 1) { ix /= mag; iz /= mag; }
    const moving = !this.dead && mag > 0.1;

    const wantAtk = inp.consume('attack') || inp.attackHeld;
    if (!this.dead) {
      if (inp.consume('sword')) this.toggleSword();
      if (wantAtk) this.tryAttack();
      if (inp.consume('skill')) this.castSkill();
      if (inp.consume('hp')) this.usePotion('hp');
      if (inp.consume('mp')) this.usePotion('mp');
      if (inp.consume('use') && this.canInteract()) this.interact();
    } else {
      ['sword', 'skill', 'hp', 'mp', 'use'].forEach((k) => inp.consume(k));
    }

    // ---- stamina / sprint ----
    if (c.stamina <= 1) this.sprintLocked = true;
    if (c.stamina >= PLAYER_BASE.sprintMinToStart) this.sprintLocked = false;
    const attacking = t < this.attackEndAt;
    const sprinting = moving && inp.sprint && !this.sprintLocked && !attacking;
    if (sprinting) {
      c.stamina = Math.max(0, c.stamina - PLAYER_BASE.sprintDrain * dt);
      this.lastSprintAt = t;
    } else if (t - this.lastSprintAt > PLAYER_BASE.staminaRegenDelay) {
      c.stamina = Math.min(st.maxStamina, c.stamina + PLAYER_BASE.staminaRegen * dt);
    }
    // health / mana regen
    if (!this.dead) {
      if (t - this.lastHurtAt > 5000) c.hp = Math.min(st.maxHp, c.hp + st.hpRegen * dt);
      c.mp = Math.min(st.maxMp, c.mp + st.mpRegen * 0.5 * dt);
    }

    // ---- movement ----
    if (moving) {
      // partial stick = walk, full stick = jog, RUN held = run (for both)
      const gait = sprinting ? 'run' : mag >= 0.85 ? 'jog' : 'walk';
      this.gait = gait;
      let speed = PLAYER_BASE[gait === 'run' ? 'sprintSpeed' : gait === 'jog' ? 'jogSpeed' : 'walkSpeed'] * st.moveMult;
      if (attacking) speed *= 0.5;
      const len = Math.max(mag, 1e-6);
      p.x += (ix / len) * speed * dt;
      p.z += (iz / len) * speed * dt;
      if (!attacking) this.yaw = lerpAngle(this.yaw, Math.atan2(ix, iz), 1 - Math.exp(-16 * dt));
    }
    // knock-back slide
    if (this.kx || this.kz) {
      p.x += this.kx * dt;
      p.z += this.kz * dt;
      const f = Math.exp(-9 * dt);
      this.kx *= f; this.kz *= f;
      if (Math.hypot(this.kx, this.kz) < 0.1) this.kx = this.kz = 0;
    }
    pushOut(p, this.dungeon.obstacles);
    pushOutGrid(p, this.dungeon.grid);

    // ---- enemies ----
    for (const e of this.enemies) {
      if (e.dead) { e.actor.update(dt); continue; } // let the death animation play
      const near = Math.hypot(e.x - p.x, e.z - p.z) < ENEMY_ACTIVE_DIST;
      if (near) {
        e.update(t, dt, p, this.dead);
        pushOut(e, this.dungeon.obstacles);
        pushOutGrid(e, this.dungeon.grid);
      }
      e.syncVisual(dt, near);
    }
    for (let i = 0; i < this.enemies.length; i++) {
      const A = this.enemies[i];
      if (A.dead || !A.near) continue;
      separate(A, p);
      for (let j = i + 1; j < this.enemies.length; j++) {
        const B = this.enemies[j];
        if (!B.dead && B.near) separate(A, B);
      }
    }
    pushOutGrid(p, this.dungeon.grid);
    this.updateEnemyBars();

    // ---- hero visual ----
    const hero = this.hero;
    hero.root.position.set(p.x, 0, p.z);
    hero.root.rotation.y = this.yaw;
    let state;
    if (this.dead) state = 'death';
    else if (t < this.attackEndAt) state = this.attackState;
    else if (t < this.hitUntil) state = 'hit';
    else if (moving) state = this.gait;
    else state = st.armed ? 'swordIdle' : 'idle';
    hero.setState(state, { timeScale: state === 'walk' ? Math.max(0.6, Math.min(1, mag)) : 1 });
    hero.update(dt);
    // blink while briefly invulnerable
    hero.root.visible = !(t < this.invulnUntil && !this.dead && Math.floor(t / 70) % 2 === 0 && t - this.lastHurtAt < 700);

    // ---- world ----
    this.updatePickups(dt, t);
    this.updateEffects(t);
    this.dungeon.update(this.clockSec, dt, p.x, p.z);
    this.shake *= Math.exp(-9 * dt);
    this.cameraFollow(1 - Math.exp(-10 * dt));

    // ---- rooms, gods, hints ----
    const room = roomAt(p.x, p.z);
    if (room && room.id !== this.roomId) {
      const first = this.roomId === null;
      this.roomId = room.id;
      if (!first) {
        this.hud.setLocation(room.name);
        this.gods.event('room', { room: room.name });
      }
    }
    this.nearCheck -= dt;
    if (this.nearCheck <= 0) {
      this.nearCheck = 0.4;
      const e = this.nearestEnemy(12, true);
      if (e && e.state === 'idle') this.gods.event('enemy_near', { enemy: e.def.name });
      if (!this.dead && c.hp / st.maxHp < 0.25) this.gods.event('low_hp');
    }
    const busy = this.enemies.some((e) => !e.dead && e.near && e.state !== 'idle' && e.state !== 'return');
    this.gods.update(dt, busy);

    this.potionCheck -= dt;
    if (this.potionCheck <= 0) {
      this.potionCheck = 0.25;
      this.hud.setPotions(this.countEffect('hp'), this.countEffect('mp'));
    }
    const interact = !this.dead && this.canInteract();
    this.hud.setUse(interact);
    this.hud.setHint(interact ? (this.input.isTouch ? 'Tap USE: rest at the shrine' : 'Press E: rest at the shrine') : '');
    this.hud.setSkill(Math.max(0, (this.skillReadyAt - t) / st.skillCooldown));
    this.hud.setSword(c.drawn, !!c.equipment.weapon);
    this.hud.update(c);

    this.saveTimer += dt;
    if (this.saveTimer > 6) { this.saveTimer = 0; this.save(); }
  }

  // ---------------------------------------------------------------- helpers

  syncSword() {
    if (!this.hero || !this.char) return;
    const has = !!this.char.equipment.weapon;
    if (this.hero.sword) this.hero.sword.group.visible = has;
    this.hero.setSwordDrawn(has && this.char.drawn);
  }

  countEffect(effect) {
    let n = 0;
    for (const s of this.char.inventory) {
      const it = s && ITEMS[s.id];
      if (it && it.type === 'consumable' && it.use && it.use[effect]) n += s.qty;
    }
    return n;
  }

  nearestEnemy(range, needSight = false) {
    let best = null, bd = range;
    for (const e of this.enemies) {
      if (e.dead || !e.near) continue;
      const d = Math.hypot(e.x - this.p.x, e.z - this.p.z);
      if (d < bd && (!needSight || lineClear(this.p.x, this.p.z, e.x, e.z, this.dungeon.grid))) { best = e; bd = d; }
    }
    return best;
  }

  canInteract() {
    const s = this.dungeon.shrine;
    return Math.hypot(this.p.x - s.x, this.p.z - s.z) < s.r + 1.8;
  }

  worldToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, behind: v.z > 1 };
  }

  floatAt(x, y, z, text, color = '#fff', size = 22, important = false) {
    if (!important && !settings.damageNumbers && /^[\d!]/.test(text)) return;
    const s = this.worldToScreen(x, y, z);
    if (!s.behind) this.hud.floatText(s.x, s.y, text, color, size);
  }

  updateEnemyBars() {
    for (const e of this.enemies) {
      if (!e.bar) continue;
      const s = this.worldToScreen(e.x, e.def.height + 0.45, e.z);
      e.bar.place(s.x, s.y);
    }
  }

  // ---------------------------------------------------------------- combat

  toggleSword() {
    const c = this.char;
    if (this.dead || !c) return;
    if (!c.equipment.weapon) {
      this.hud.toast('No weapon equipped. Open System (S) > Inventory.', '#ffd45a');
      audio.play('error');
      return;
    }
    if (this.time < this.attackEndAt) return;
    c.toggleDrawn();
    this.syncSword();
    audio.play(c.drawn ? 'draw' : 'sheathe');
    this.actionLockUntil = this.time + 250;
    this.hero.setTint(0x9fe8ff, 0.8);
    this.after(140, () => this.hero && this.hero.setTint(null));
    this.hud.toast(c.drawn ? 'Sword drawn' : 'Sword sheathed: fighting with fists', '#7fe9ff');
    this.gods.event(c.drawn ? 'draw' : 'sheathe');
  }

  rollDamage(def, mult = 1, flat = null) {
    const st = this.char.stats;
    let d = (flat ?? st.damage) * mult * (0.9 + Math.random() * 0.2);
    const crit = flat === null && Math.random() < st.crit;
    if (crit) d *= 1.8;
    d -= def.defense * 0.6;
    return { amount: Math.max(1, Math.round(d)), crit };
  }

  tryAttack() {
    const c = this.char, st = c.stats, t = this.time, p = this.p;
    if (t < this.nextAttackAt || t < this.actionLockUntil || t < this.hitUntil - 100) return;
    const armed = st.armed;
    const cost = armed ? 8 : 5;
    if (c.stamina < cost) { this.nextAttackAt = t + 250; return; }
    c.stamina -= cost;
    this.lastSprintAt = t;
    const ms = (armed ? 620 : 360) / st.atkSpeed;
    this.nextAttackAt = t + ms * 0.92;
    this.attackEndAt = t + ms;

    // aim: toward the nearest monster (if auto-aim) or the way we're moving/facing
    let aim = this.yaw;
    const target = settings.autoAim ? this.nearestEnemy(armed ? 3.4 : 2.6) : null;
    if (target) aim = Math.atan2(target.x - p.x, target.z - p.z);
    else {
      const a = this.input.axis();
      if (Math.hypot(a.x, a.y) > 0.3) aim = Math.atan2(a.x, a.y);
    }
    this.yaw = aim;

    if (armed) this.attackState = 'slash';
    else { this.punchAlt = !this.punchAlt; this.attackState = this.punchAlt ? 'punch2' : 'punch'; }
    this.hero.setState(this.attackState, { restart: true, duration: ms / 1000 });
    audio.play(armed ? 'swing' : 'punch');
    this.arcEffect(aim, armed);
    this.after(ms * 0.42, () => this.resolveMelee(aim, armed));
    if (!armed && this.nearestEnemy(9)) this.gods.event('fists');
  }

  resolveMelee(aim, armed) {
    if (!this.char || this.dead) return;
    const t = this.time, p = this.p;
    const range = armed ? 2.6 : 1.8;
    const arc = armed ? 1.15 : 0.95;
    let hits = 0;
    for (const e of [...this.enemies]) {
      if (e.dead || !e.near) continue;
      const dx = e.x - p.x, dz = e.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + e.r) continue;
      let diff = Math.atan2(dx, dz) - aim;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(diff) > arc && dist > e.r + 0.5) continue;
      const { amount, crit } = this.rollDamage(e.def);
      e.takeHit(amount, p.x, p.z, t, armed ? 4.8 : 3.2);
      hits++;
      this.floatAt(e.x, e.def.height + 0.2, e.z, crit ? `${amount}!` : String(amount), crit ? '#ffd45a' : '#ffffff', crit ? 30 : 22);
      if (crit) { audio.play('crit'); this.gods.event('crit'); } else audio.play(armed ? 'hit' : 'punch');
      this.shake = Math.max(this.shake, crit ? 0.35 : 0.16);
    }
    return hits;
  }

  castSkill() {
    const c = this.char, st = c.stats, t = this.time;
    if (t < this.skillReadyAt || t < this.actionLockUntil) return;
    if (c.mp < st.skillCost) {
      this.hud.toast('Not enough MP', '#6ea8ff');
      audio.play('error');
      return;
    }
    c.mp -= st.skillCost;
    this.skillReadyAt = t + st.skillCooldown;
    this.attackState = 'cast';
    this.attackEndAt = t + 520;
    this.nextAttackAt = t + 520;
    this.hero.setState('cast', { restart: true, duration: 0.5 });
    audio.play('spell');
    this.ringEffect(this.p.x, this.p.z, 4.4, 0x6fd8ff, 520);
    this.gods.event('skill');
    this.after(220, () => {
      if (!this.char || this.dead) return;
      for (const e of [...this.enemies]) {
        if (e.dead || !e.near) continue;
        if (Math.hypot(e.x - this.p.x, e.z - this.p.z) > 4.4 + e.r) continue;
        const { amount } = this.rollDamage(e.def, 1, st.skillDamage);
        e.takeHit(amount, this.p.x, this.p.z, this.time, 7);
        this.floatAt(e.x, e.def.height + 0.2, e.z, String(amount), '#7fe9ff', 26);
      }
      this.shake = Math.max(this.shake, 0.3);
    });
  }

  usePotion(effect) {
    const c = this.char;
    const it = c.useFirst(effect);
    if (!it) {
      this.hud.toast(this.countEffect(effect) ? (effect === 'hp' ? 'HP is full' : 'MP is full') : `No ${effect === 'hp' ? 'health' : 'mana'} potions`, '#ffd45a');
      return;
    }
    audio.play('potion');
    this.floatAt(this.p.x, 2.2, this.p.z, effect === 'hp' ? '+HP' : '+MP', effect === 'hp' ? '#6dff9a' : '#6ea8ff', 24, true);
    this.gods.event('potion');
  }

  interact() {
    const t = this.time;
    if (t < this.shrineReadyAt) {
      this.hud.toast(`The shrine is recharging (${Math.ceil((this.shrineReadyAt - t) / 1000)}s)`, '#ffd45a');
      return;
    }
    const c = this.char;
    c.hp = c.stats.maxHp; c.mp = c.stats.maxMp; c.stamina = c.stats.maxStamina;
    this.shrineReadyAt = t + 60000;
    audio.play('potion');
    this.hud.notify('[ SYSTEM ]\nThe shrine restores you.\nHP / MP / Stamina refilled.');
    this.gods.event('shrine');
    this.save();
  }

  // Called by monsters
  damagePlayer(raw, srcX, srcZ) {
    const c = this.char, st = c.stats, t = this.time;
    if (this.dead || t < this.invulnUntil) return;
    if (Math.random() < st.evade) {
      this.floatAt(this.p.x, 2.2, this.p.z, 'DODGE', '#7fe9ff', 24, true);
      audio.play('dodge');
      this.invulnUntil = t + 350;
      this.gods.event('dodge');
      return;
    }
    const dmg = Math.max(1, Math.round(raw * (1 - st.reduction)));
    c.hp = Math.max(0, c.hp - dmg);
    this.lastHurtAt = t;
    this.hitUntil = t + 260;
    this.invulnUntil = t + 600;
    const a = Math.atan2(this.p.z - srcZ, this.p.x - srcX);
    this.kx = Math.cos(a) * 5;
    this.kz = Math.sin(a) * 5;
    this.shake = Math.max(this.shake, 0.45);
    this.floatAt(this.p.x, 2.1, this.p.z, `-${dmg}`, '#ff5566', 26, true);
    audio.play('hurt');
    if (c.hp <= 0) { this.defeat(); return; }
    this.gods.event('hurt');
    if (c.hp / st.maxHp < 0.25) this.gods.event('low_hp');
  }

  defeat() {
    const c = this.char;
    this.dead = true;
    c.deaths += 1;
    audio.play('death');
    this.gods.event('defeat');
    this.hud.notify('[ SYSTEM ]\nYou have fallen.\nRevival in progress...');
    this.after(2800, () => {
      if (!this.char) return;
      c.loseXp(Math.floor(c.xp * 0.1));
      c.hp = c.stats.maxHp;
      c.mp = Math.max(c.mp, c.stats.maxMp * 0.5);
      this.p.x = PLAYER_SPAWN.x;
      this.p.z = PLAYER_SPAWN.z;
      this.dead = false;
      this.kx = this.kz = 0;
      this.invulnUntil = this.time + 1500;
      this.lastHurtAt = this.time;
      this.hero.setState('idle', { restart: true });
      this.hud.notify('[ SYSTEM ]\nRevived at the entrance.\nYou lost 10% of your EXP.');
      this.save();
    });
  }

  // ---------------------------------------------------------------- monsters

  onEnemyAggro(e) {
    this.gods.event('aggro', { enemy: e.def.name });
  }

  onEnemyWindup(e) {
    this.gods.event('windup', { enemy: e.def.name });
  }

  onEnemyKilled(e) {
    const c = this.char, def = e.def;
    audio.play('kill');
    this.floatAt(e.x, def.height + 0.6, e.z, `+${def.xp} EXP`, '#9fd0ff', 20, true);
    const levels = c.addXp(def.xp);
    const titles = c.recordKill(def.id);

    const t = this.time;
    this.streak = t - this.lastKillAt < 8000 ? this.streak + 1 : 1;
    this.lastKillAt = t;
    this.gods.event('kill', { enemy: def.name });
    if (this.streak >= 3) this.gods.event('kill_streak', { streak: this.streak });

    for (const d of rollLoot(def)) {
      this.spawnPickup(d.id, d.qty, e.x + (Math.random() - 0.5) * 0.8, e.z + (Math.random() - 0.5) * 0.8);
    }
    if (levels) {
      audio.play('levelup');
      this.hud.notify(`[ SYSTEM ]\nLEVEL UP!  Lv ${c.level}  (Rank ${c.stats.rank})\n+${levels * 5} stat points. Press S to spend them.`);
      this.floatAt(this.p.x, 2.4, this.p.z, 'LEVEL UP!', '#ffd45a', 32, true);
      this.ringEffect(this.p.x, this.p.z, 3, 0xffd45a, 800);
      this.gods.event('level_up', { level: c.level });
    }
    for (const ti of titles) {
      this.hud.toast(`Title earned: ${ti.name}`, '#ffd45a');
      this.gods.event('title', { title: ti.name });
    }
    this.after(2200, () => this.scene.remove(e.actor.root));
    this.after(2300, () => { this.enemies = this.enemies.filter((x) => x !== e); });
    this.save();
  }

  // ---------------------------------------------------------------- pickups

  spawnPickup(id, qty, x, z) {
    const it = ITEMS[id];
    const col = new THREE.Color((RARITY[it.rarity] || RARITY.common).color);
    const group = new THREE.Group();
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.4 }),
    );
    gem.position.y = 0.6;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: col, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    spr.scale.set(1.5, 1.5, 1);
    spr.position.y = 0.6;
    group.add(gem, spr);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.pickups.push({ id, qty, x, z, group, gem, born: this.time, phase: Math.random() * 6 });
  }

  updatePickups(dt, t) {
    const c = this.char;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.gem.rotation.y += dt * 2.2;
      pk.gem.position.y = 0.6 + Math.sin(t / 300 + pk.phase) * 0.1;
      if (t - pk.born > 180000) { this.scene.remove(pk.group); this.pickups.splice(i, 1); continue; }
      if (this.dead || Math.hypot(pk.x - this.p.x, pk.z - this.p.z) > 1.3) continue;
      if (!c.canAdd(pk.id)) {
        if (!pk.warned) { pk.warned = true; this.hud.toast('Your bag is full!', '#ff7a7a'); }
        continue;
      }
      const left = c.add(pk.id, pk.qty);
      const got = pk.qty - left;
      if (got <= 0) continue;
      const it = ITEMS[pk.id];
      const colr = (RARITY[it.rarity] || RARITY.common).color;
      this.floatAt(this.p.x, 2.3, this.p.z, `+${got} ${it.name}`, colr, 20, true);
      audio.play('pickup');
      if (isRare(pk.id)) {
        this.hud.notify(`[ SYSTEM ]\nRare item obtained!\n${it.name}`);
        this.gods.event('rare_loot', { item: it.name });
      } else {
        this.gods.event('loot', { item: it.name });
      }
      if (left > 0) pk.qty = left;
      else { this.scene.remove(pk.group); this.pickups.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- effects

  addEffect(mesh, ms, grow = 0) {
    this.scene.add(mesh);
    const mat = mesh.material;
    this.effects.push({ mesh, mat, start: this.time, ms, grow, base: mat.opacity });
  }

  arcEffect(aim, armed) {
    const len = Math.PI * (armed ? 0.95 : 0.6);
    const geo = new THREE.RingGeometry(armed ? 0.9 : 0.5, armed ? 2.3 : 1.5, 20, 1, -len / 2, len);
    const mat = new THREE.MeshBasicMaterial({
      color: armed ? 0xbfeaff : 0xffc27a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    // after rotating the ring flat, its local +x is world +x; turn it to face `aim` (0 = +z)
    const holder = new THREE.Group();
    holder.position.set(this.p.x, 1.0, this.p.z);
    holder.rotation.y = aim - Math.PI / 2; // arc is centred on local +x
    holder.add(m);
    holder.material = mat;
    this.addEffect(holder, armed ? 200 : 140, 0.15);
  }

  ringEffect(x, z, radius, color, ms) {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 48), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.12, z);
    m.userData.radius = radius;
    this.addEffect(m, ms, -1);
  }

  removeEffect(f) {
    this.scene.remove(f.mesh);
    f.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    f.mat.dispose();
  }

  updateEffects(t) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const f = this.effects[i];
      const k = (t - f.start) / f.ms;
      const mat = f.mat;
      if (k >= 1) {
        this.removeEffect(f);
        this.effects.splice(i, 1);
        continue;
      }
      mat.opacity = f.base * (1 - k);
      if (f.grow === -1) f.mesh.scale.setScalar(0.3 + k * (f.mesh.userData.radius - 0.3)); // expanding ring
      else if (f.grow) f.mesh.scale.setScalar(1 + k * f.grow);
    }
  }
}
