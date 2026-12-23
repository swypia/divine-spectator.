import { GODS, EVENTS, LINES } from '../data/gods.js';
import { bus } from '../core/eventBus.js';

// The Gods watch and comment. Game code calls gods.event('kill', { enemy: 'Rift Crawler' })
// and a God may reply in the chat. Messages are rate-limited so chat never spams.
export class Gods {
  constructor(saved = {}) {
    this.clock = 0; // ms of game time
    this.lastAnyAt = -99999;
    this.lastEventAt = {};
    this.lastGod = null;
    this.history = [];
    this.interest = {};
    for (const id of Object.keys(GODS)) {
      const v = saved && Number(saved[id]);
      this.interest[id] = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 10;
    }
    this.minGap = 3200;
    this.idleFor = 0;
    this.nextAmbientAt = 20000 + Math.random() * 15000;
    this.ctx = { name: 'Hunter' };
  }

  setContext(ctx) {
    this.ctx = { ...this.ctx, ...ctx };
  }

  // Resets timers when playing starts, but keeps interest and history
  resetTimers() {
    this.clock = 0;
    this.lastAnyAt = -99999;
    this.lastEventAt = {};
    this.idleFor = 0;
    this.nextAmbientAt = 20000 + Math.random() * 15000;
  }

  // Called every frame while playing (dt in seconds). `busy` is true during fights.
  update(dt, busy = false) {
    this.clock += dt * 1000;
    this.idleFor = busy ? 0 : this.idleFor + dt * 1000;
    if (this.clock >= this.nextAmbientAt) {
      this.nextAmbientAt = this.clock + 25000 + Math.random() * 20000;
      this.event('ambient');
    }
    if (this.idleFor > 40000) {
      this.idleFor = 0;
      this.event('idle');
    }
  }

  // Returns true if a God spoke
  event(name, extra = {}) {
    const cfg = EVENTS[name];
    const pool = LINES[name];
    if (!cfg || !pool) return false;
    const t = this.clock;
    if (t - (this.lastEventAt[name] ?? -99999) < cfg.cooldown) return false;
    if (!cfg.force && t - this.lastAnyAt < this.minGap) return false;
    if (Math.random() > cfg.chance) return false;

    // Pick a God that has lines for this event; favour those who are more "interested"
    const ids = Object.keys(pool).filter((id) => GODS[id] && pool[id].length);
    if (!ids.length) return false;
    const weights = ids.map((id) => (id === this.lastGod ? 0.4 : 1) * (0.6 + this.interest[id] / 100));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    let godId = ids[0];
    for (let i = 0; i < ids.length; i++) {
      r -= weights[i];
      if (r <= 0) { godId = ids[i]; break; }
    }
    const lines = pool[godId];
    const raw = lines[Math.floor(Math.random() * lines.length)];
    const vars = { ...this.ctx, ...extra };
    const text = raw.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));

    this.lastEventAt[name] = t;
    this.lastAnyAt = t;
    this.lastGod = godId;
    this.interest[godId] = Math.min(100, this.interest[godId] + 1);
    const g = GODS[godId];
    const msg = { god: godId, name: g.name, title: g.title, color: g.color, text, at: Date.now() };
    this.history.push(msg);
    if (this.history.length > 80) this.history.shift();
    bus.emit('god-message', msg);
    return true;
  }
}
