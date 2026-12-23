import { ITEMS, EQUIP_SLOTS, isEquipment } from '../data/items.js';
import { bus } from '../core/eventBus.js';

// The player's character sheet: level, attributes, inventory, equipment, titles.
// Pure logic (no graphics), so it can be tested on its own.

export const ATTRS = ['str', 'agi', 'vit', 'int', 'per', 'wis'];
export const ATTR_INFO = {
  str: { name: 'Strength', desc: 'Physical damage.' },
  agi: { name: 'Agility', desc: 'Move speed, attack speed, evasion, stamina.' },
  vit: { name: 'Vitality', desc: 'Max HP, defense, HP regeneration.' },
  int: { name: 'Intelligence', desc: 'Max MP and skill damage.' },
  per: { name: 'Perception', desc: 'Critical hit chance.' },
  wis: { name: 'Wisdom', desc: 'MP regeneration and shorter skill cooldown.' },
};

export const BAG_SIZE = 24;
export const POINTS_PER_LEVEL = 5;
export const BASE_ATTR = 10;

export const xpForLevel = (level) => Math.round(100 * Math.pow(1.4, level - 1));

const RANKS = [
  [80, 'SSS'], [70, 'SS'], [60, 'S'], [50, 'A'], [40, 'B'], [30, 'C'], [20, 'D'], [10, 'E'], [1, 'F'],
];
export function rankForLevel(level) {
  return RANKS.find(([min]) => level >= min)[1];
}

export const TITLES = [
  { id: 'first_blood', name: 'First Blood', desc: 'Defeat your first monster.', bonus: { str: 1 }, test: (c) => c.kills.total >= 1 },
  { id: 'crawler_slayer', name: 'Crawler Slayer', desc: 'Defeat 15 Rift Crawlers.', bonus: { agi: 2 }, test: (c) => (c.kills.rift_crawler || 0) >= 15 },
  { id: 'hollow_breaker', name: 'Hollow Breaker', desc: 'Defeat 10 Hollow Warriors.', bonus: { str: 2 }, test: (c) => (c.kills.hollow_warrior || 0) >= 10 },
  { id: 'survivor', name: 'Survivor', desc: 'Reach level 5.', bonus: { vit: 2 }, test: (c) => c.level >= 5 },
];

const clampNum = (v, lo, hi, fallback) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback);

export class Character {
  constructor(data = {}) {
    this.name = typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 16) : 'Hunter';
    this.age = clampNum(data.age, 1, 999, 20);
    this.level = clampNum(Math.floor(data.level), 1, 999, 1);
    this.xp = clampNum(data.xp, 0, 1e9, 0);
    this.points = clampNum(Math.floor(data.points), 0, 99999, 0);
    this.attrs = {};
    for (const a of ATTRS) this.attrs[a] = clampNum(Math.floor(data.attrs && data.attrs[a]), 1, 9999, BASE_ATTR);
    this.kills = { total: 0, ...(data.kills || {}) };
    this.deaths = clampNum(data.deaths, 0, 1e6, 0);
    this.titles = Array.isArray(data.titles) ? data.titles.filter((id) => TITLES.some((t) => t.id === id)) : [];
    this.drawn = !!data.drawn; // sword drawn (in hand) or on the back
    this.flags = data.flags || {};

    this.inventory = Array.from({ length: BAG_SIZE }, (_, i) => {
      const s = data.inventory && data.inventory[i];
      return s && ITEMS[s.id] ? { id: s.id, qty: clampNum(Math.floor(s.qty), 1, 99, 1) } : null;
    });
    this.equipment = {};
    for (const slot of EQUIP_SLOTS) {
      const id = data.equipment && data.equipment[slot];
      this.equipment[slot] = id && ITEMS[id] && ITEMS[id].type === slot ? id : null;
    }

    this.stats = this.derive();
    this.hp = clampNum(data.hp, 0, 1e9, this.stats.maxHp);
    this.mp = clampNum(data.mp, 0, 1e9, this.stats.maxMp);
    this.stamina = clampNum(data.stamina, 0, 1e9, this.stats.maxStamina);
    if (this.hp <= 0) this.hp = this.stats.maxHp;
    this.clampVitals();
  }

  static fresh() {
    const c = new Character({
      level: 1, points: 0,
      inventory: [
        { id: 'health_potion', qty: 3 },
        { id: 'mana_potion', qty: 2 },
      ],
      equipment: { weapon: 'iron_sword', chest: 'hunter_coat', feet: 'scuffed_boots' },
    });
    c.hp = c.stats.maxHp;
    c.mp = c.stats.maxMp;
    c.stamina = c.stats.maxStamina;
    return c;
  }

  // ---------- Derived numbers ----------

  gearTotals() {
    const t = { weaponDmg: 0, def: 0, hp: 0, mp: 0, str: 0, agi: 0, vit: 0, int: 0, per: 0, wis: 0 };
    for (const slot of EQUIP_SLOTS) {
      const it = this.equipment[slot] && ITEMS[this.equipment[slot]];
      if (!it || !it.stats) continue;
      for (const k of Object.keys(it.stats)) t[k] = (t[k] || 0) + it.stats[k];
    }
    return t;
  }

  titleBonus() {
    const t = {};
    for (const id of this.titles) {
      const def = TITLES.find((x) => x.id === id);
      if (!def) continue;
      for (const k of Object.keys(def.bonus)) t[k] = (t[k] || 0) + def.bonus[k];
    }
    return t;
  }

  // Everything the game needs to know about the character right now
  derive() {
    const gear = this.gearTotals();
    const tb = this.titleBonus();
    const a = {};
    for (const k of ATTRS) a[k] = this.attrs[k] + (gear[k] || 0) + (tb[k] || 0);
    const weapon = this.equipment.weapon && ITEMS[this.equipment.weapon];
    const armed = !!weapon && this.drawn;
    const defense = gear.def + a.vit * 0.5;
    return {
      total: a,
      maxHp: Math.round(80 + a.vit * 4 + this.level * 6 + gear.hp),
      maxMp: Math.round(20 + a.int * 3 + a.wis * 1.5 + gear.mp),
      maxStamina: Math.round(100 + a.agi * 1.5),
      armed,
      damage: armed ? gear.weaponDmg + a.str * 0.9 : 3 + a.str * 0.5,
      defense,
      reduction: Math.min(0.6, defense / (defense + 40)),
      crit: Math.min(0.6, 0.05 + a.per * 0.004),
      atkSpeed: Math.min(1.6, 1 + a.agi * 0.01),
      moveMult: Math.min(1.3, 1 + (a.agi - BASE_ATTR) * 0.006),
      evade: Math.min(0.25, a.agi * 0.003),
      hpRegen: 0.6 + a.vit * 0.08,
      mpRegen: 1 + a.wis * 0.15,
      skillDamage: 12 + a.int * 2.2,
      skillCost: 20,
      skillCooldown: Math.max(2500, 6000 - a.wis * 60),
      xpToNext: xpForLevel(this.level),
      rank: rankForLevel(this.level),
    };
  }

  refresh() {
    this.stats = this.derive();
    this.clampVitals();
    bus.emit('char-changed', this);
  }

  clampVitals() {
    this.hp = Math.max(0, Math.min(this.stats.maxHp, this.hp));
    this.mp = Math.max(0, Math.min(this.stats.maxMp, this.mp));
    this.stamina = Math.max(0, Math.min(this.stats.maxStamina, this.stamina));
  }

  // ---------- Progress ----------

  // Returns how many levels were gained
  addXp(amount) {
    this.xp += amount;
    let gained = 0;
    while (this.xp >= xpForLevel(this.level)) {
      this.xp -= xpForLevel(this.level);
      this.level += 1;
      this.points += POINTS_PER_LEVEL;
      gained += 1;
    }
    if (gained) {
      this.stats = this.derive();
      this.hp = this.stats.maxHp;
      this.mp = this.stats.maxMp;
      this.stamina = this.stats.maxStamina;
    }
    bus.emit('char-changed', this);
    return gained;
  }

  loseXp(amount) {
    this.xp = Math.max(0, this.xp - amount); // never drops a level
  }

  spendPoint(attr) {
    if (!ATTRS.includes(attr) || this.points <= 0) return false;
    this.points -= 1;
    this.attrs[attr] += 1;
    this.refresh();
    return true;
  }

  // Free respec: gives every spent point back
  respec() {
    let spent = 0;
    for (const a of ATTRS) {
      spent += this.attrs[a] - BASE_ATTR;
      this.attrs[a] = BASE_ATTR;
    }
    this.points += spent;
    this.refresh();
    return spent;
  }

  setName(name) {
    const n = String(name || '').replace(/[<>]/g, '').trim().slice(0, 16).trim();
    if (n) this.name = n;
    bus.emit('char-changed', this);
    return this.name;
  }

  setAge(age) {
    this.age = clampNum(Math.floor(Number(age)), 1, 999, this.age);
    bus.emit('char-changed', this);
    return this.age;
  }

  // Records a kill and returns any newly earned titles
  recordKill(enemyId) {
    this.kills.total += 1;
    this.kills[enemyId] = (this.kills[enemyId] || 0) + 1;
    return this.checkTitles();
  }

  checkTitles() {
    const earned = [];
    for (const t of TITLES) {
      if (!this.titles.includes(t.id) && t.test(this)) {
        this.titles.push(t.id);
        earned.push(t);
      }
    }
    if (earned.length) this.refresh();
    return earned;
  }

  // ---------- Inventory ----------

  maxStack(id) {
    return ITEMS[id].stack || 1;
  }

  // Adds items. Returns how many did NOT fit.
  add(id, qty = 1) {
    if (!ITEMS[id]) return qty;
    const max = this.maxStack(id);
    for (const s of this.inventory) {
      if (qty <= 0) break;
      if (s && s.id === id && s.qty < max) {
        const put = Math.min(max - s.qty, qty);
        s.qty += put;
        qty -= put;
      }
    }
    for (let i = 0; i < this.inventory.length && qty > 0; i++) {
      if (!this.inventory[i]) {
        const put = Math.min(max, qty);
        this.inventory[i] = { id, qty: put };
        qty -= put;
      }
    }
    bus.emit('inventory-changed');
    return qty;
  }

  canAdd(id) {
    const max = this.maxStack(id);
    return this.inventory.some((s) => !s || (s.id === id && s.qty < max));
  }

  count(id) {
    return this.inventory.reduce((n, s) => n + (s && s.id === id ? s.qty : 0), 0);
  }

  removeAt(index, qty = 1) {
    const s = this.inventory[index];
    if (!s) return false;
    s.qty -= qty;
    if (s.qty <= 0) this.inventory[index] = null;
    bus.emit('inventory-changed');
    return true;
  }

  // Equip the item in bag slot `index`. The old item (if any) goes back to that slot.
  equipFromBag(index) {
    const s = this.inventory[index];
    const it = s && ITEMS[s.id];
    if (!isEquipment(it)) return false;
    const slot = it.type;
    const old = this.equipment[slot];
    this.equipment[slot] = it.id;
    this.inventory[index] = old ? { id: old, qty: 1 } : null;
    this.refresh();
    bus.emit('inventory-changed');
    bus.emit('equipped', slot, it.id);
    return true;
  }

  unequip(slot) {
    const id = this.equipment[slot];
    if (!id) return false;
    if (!this.canAdd(id)) return false; // bag full
    this.equipment[slot] = null;
    this.add(id, 1);
    if (slot === 'weapon') this.drawn = false;
    this.refresh();
    bus.emit('equipped', slot, null);
    return true;
  }

  // Uses a consumable from bag slot `index`. Returns the item used or null.
  useAt(index) {
    const s = this.inventory[index];
    const it = s && ITEMS[s.id];
    if (!it || it.type !== 'consumable') return null;
    const u = it.use || {};
    if (u.hp && this.hp >= this.stats.maxHp && !u.mp) return null;
    if (u.mp && this.mp >= this.stats.maxMp && !u.hp) return null;
    if (u.hp) this.hp = Math.min(this.stats.maxHp, this.hp + u.hp);
    if (u.mp) this.mp = Math.min(this.stats.maxMp, this.mp + u.mp);
    this.removeAt(index, 1);
    bus.emit('char-changed', this);
    return it;
  }

  // Uses the first potion of a given effect ('hp' or 'mp')
  useFirst(effect) {
    for (let i = 0; i < this.inventory.length; i++) {
      const s = this.inventory[i];
      const it = s && ITEMS[s.id];
      if (it && it.type === 'consumable' && it.use && it.use[effect]) return this.useAt(i);
    }
    return null;
  }

  // Sorts the bag: equipment first, then by rarity (best first), then name
  sortBag() {
    const order = { weapon: 0, head: 1, chest: 2, hands: 3, feet: 4, accessory: 5, consumable: 6, material: 7 };
    const rar = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythical: 5, divine: 6 };
    const items = this.inventory.filter(Boolean).sort((a, b) => {
      const A = ITEMS[a.id], B = ITEMS[b.id];
      return order[A.type] - order[B.type] || rar[B.rarity] - rar[A.rarity] || A.name.localeCompare(B.name);
    });
    this.inventory = Array.from({ length: BAG_SIZE }, (_, i) => items[i] || null);
    bus.emit('inventory-changed');
  }

  toggleDrawn() {
    if (!this.equipment.weapon) return false;
    this.drawn = !this.drawn;
    this.refresh();
    return true;
  }

  serialize() {
    return {
      name: this.name, age: this.age, level: this.level, xp: this.xp, points: this.points,
      attrs: { ...this.attrs }, inventory: this.inventory.map((s) => (s ? { ...s } : null)),
      equipment: { ...this.equipment }, drawn: this.drawn, kills: { ...this.kills },
      deaths: this.deaths, titles: [...this.titles], flags: { ...this.flags },
      hp: this.hp, mp: this.mp, stamina: this.stamina,
    };
  }
}
