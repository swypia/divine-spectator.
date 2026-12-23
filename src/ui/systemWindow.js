import { bus } from '../core/eventBus.js';
import { esc } from '../core/util.js';
import { audio } from '../core/audio.js';
import {
  ITEMS, RARITY, EQUIP_SLOTS, SLOT_LABEL, STAT_LABEL, isEquipment,
} from '../data/items.js';
import { ATTRS, ATTR_INFO, TITLES, BAG_SIZE, BASE_ATTR } from '../systems/character.js';
import { GODS } from '../data/gods.js';
import { hud } from './hud.js';
import { windows } from './windows.js';

// The "System" window (the S button): status, inventory, and the Gods' interest.
// Everything here edits the real Character, nothing is a mock-up.

let game = null;
let root = null;
let tab = 'status';
let sel = null; // { kind: 'bag', i } | { kind: 'eq', slot }
let confirmDrop = false;

const ID = 'system';
const char = () => game.char;
const color = (id) => (RARITY[ITEMS[id].rarity] || RARITY.common).color;
const f1 = (n) => (Math.round(n * 10) / 10).toString();
const pct = (n) => `${Math.round(n * 1000) / 10}%`;

// ---------- STATUS ----------

function statusTab() {
  const c = char(), s = c.stats, g = c.gearTotals();
  const weapon = c.equipment.weapon ? ITEMS[c.equipment.weapon] : null;
  const attrRows = ATTRS.map((k) => {
    const bonus = s.total[k] - c.attrs[k];
    return `<div class="attr">
      <div><b>${ATTR_INFO[k].name}</b><small>${esc(ATTR_INFO[k].desc)}</small></div>
      <span class="val">${s.total[k]}${bonus ? `<em> (+${bonus})</em>` : ''}</span>
      <button class="plus" data-act="spend" data-attr="${k}" ${c.points > 0 ? '' : 'disabled'} title="Spend 1 point">+</button>
    </div>`;
  }).join('');
  const titles = c.titles.length
    ? c.titles.map((id) => {
      const t = TITLES.find((x) => x.id === id);
      const bonus = Object.entries(t.bonus).map(([k, v]) => `+${v} ${k.toUpperCase()}`).join(' ');
      return `<div class="title"><b>${esc(t.name)}</b><small>${bonus}</small></div>`;
    }).join('')
    : '<p class="dim">No titles yet. Titles are earned by playing.</p>';
  const next = TITLES.filter((t) => !c.titles.includes(t.id)).map((t) => `<li>${esc(t.name)}: ${esc(t.desc)}</li>`).join('');

  return `<div class="cols three">
    <section class="card">
      <h3>HUNTER</h3>
      <label class="field"><span>Name</span><input id="in-name" maxlength="16" value="${esc(c.name)}" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span>Age</span><input id="in-age" type="number" inputmode="numeric" min="1" max="999" value="${c.age}"></label>
      <div class="kv"><span>Level</span><b>${c.level}</b></div>
      <div class="kv"><span>Rank</span><b class="rank">${s.rank}</b></div>
      <div class="xpbar"><i style="width:${Math.min(100, (c.xp / s.xpToNext) * 100)}%"></i><span>EXP ${Math.floor(c.xp)} / ${s.xpToNext}</span></div>
      <div class="kv"><span>Monsters slain</span><b>${c.kills.total}</b></div>
      <div class="kv"><span>Defeats</span><b>${c.deaths}</b></div>
    </section>

    <section class="card">
      <h3>ATTRIBUTES <em class="pts ${c.points > 0 ? 'on' : ''}">Points: ${c.points}</em></h3>
      ${attrRows}
      <button class="btn small" data-act="respec" ${ATTRS.some((k) => c.attrs[k] > BASE_ATTR) ? '' : 'disabled'}>Reset attributes (free)</button>
      <p class="dim">Each level gives 5 points.</p>
    </section>

    <section class="card">
      <h3>STATS</h3>
      <div class="kv"><span>Max HP</span><b>${s.maxHp}</b></div>
      <div class="kv"><span>Max MP</span><b>${s.maxMp}</b></div>
      <div class="kv"><span>Stamina</span><b>${s.maxStamina}</b></div>
      <div class="kv"><span>Damage (fists)</span><b>${f1(3 + s.total.str * 0.5)}</b></div>
      <div class="kv"><span>Damage (sword)</span><b>${weapon ? f1(g.weaponDmg + s.total.str * 0.9) : '-'}</b></div>
      <div class="kv"><span>Defense</span><b>${f1(s.defense)} (${pct(s.reduction)})</b></div>
      <div class="kv"><span>Crit chance</span><b>${pct(s.crit)}</b></div>
      <div class="kv"><span>Attack speed</span><b>x${f1(s.atkSpeed)}</b></div>
      <div class="kv"><span>Move speed</span><b>x${f1(s.moveMult)}</b></div>
      <div class="kv"><span>Evade</span><b>${pct(s.evade)}</b></div>
      <div class="kv"><span>HP regen</span><b>${f1(s.hpRegen)}/s</b></div>
      <div class="kv"><span>MP regen</span><b>${f1(s.mpRegen * 0.5)}/s</b></div>
      <div class="kv"><span>Rift Pulse</span><b>${Math.round(s.skillDamage)} dmg, ${s.skillCost} MP</b></div>
      <h3>TITLES</h3>
      ${titles}
      ${next ? `<details><summary>Locked titles</summary><ul class="dim">${next}</ul></details>` : ''}
    </section>
  </div>`;
}

// ---------- INVENTORY ----------

function cell(id, qty, attrs) {
  if (!id) return '<div class="cell empty"></div>';
  const it = ITEMS[id];
  return `<button class="cell ${attrs.cls || ''}" ${attrs.data} style="--rc:${color(id)}" title="${esc(it.name)}">
    <span class="glyph">${it.glyph}</span>${qty > 1 ? `<i class="qty">${qty}</i>` : ''}</button>`;
}

function statLines(it, compareTo) {
  const keys = new Set([...Object.keys(it.stats || {}), ...Object.keys((compareTo && compareTo.stats) || {})]);
  return [...keys].map((k) => {
    const v = (it.stats && it.stats[k]) || 0;
    const old = (compareTo && compareTo.stats && compareTo.stats[k]) || 0;
    let diff = '';
    if (compareTo && compareTo !== it) {
      const d = v - old;
      if (d) diff = `<em class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</em>`;
    }
    return `<div class="kv"><span>${STAT_LABEL[k] || k}</span><b>${v ? '+' + v : '0'} ${diff}</b></div>`;
  }).join('');
}

function detailPanel() {
  const c = char();
  if (!sel) {
    return `<h3>ITEM</h3><p class="dim">Select an item to see what it does.</p>
      <p class="dim">Tip: you can also press <b>Q</b> in the dungeon (or the SWORD button) to draw or sheathe your blade.</p>`;
  }
  let id = null, buttons = '', note = '';
  if (sel.kind === 'bag') {
    const s = c.inventory[sel.i];
    if (!s) { sel = null; return detailPanel(); }
    id = s.id;
    const it = ITEMS[id];
    if (isEquipment(it)) buttons += `<button class="btn" data-act="equip" data-i="${sel.i}">Equip</button>`;
    if (it.type === 'consumable') buttons += `<button class="btn" data-act="use" data-i="${sel.i}">Use</button>`;
    buttons += `<button class="btn danger" data-act="drop" data-i="${sel.i}">${confirmDrop ? 'Tap again to discard' : 'Discard'}</button>`;
    if (s.qty > 1) note = `<div class="kv"><span>Quantity</span><b>${s.qty}</b></div>`;
  } else {
    id = c.equipment[sel.slot];
    if (!id) { sel = null; return detailPanel(); }
    buttons = `<button class="btn" data-act="unequip" data-slot="${sel.slot}">Unequip</button>`;
    if (sel.slot === 'weapon') buttons += `<button class="btn" data-act="toggle-sword">${c.drawn ? 'Sheathe' : 'Draw'} sword</button>`;
  }
  const it = ITEMS[id];
  const eqId = isEquipment(it) ? c.equipment[it.type] : null;
  const compareTo = sel.kind === 'bag' && eqId ? ITEMS[eqId] : null;
  return `<h3 style="color:${color(id)}">${esc(it.name)}</h3>
    <div class="tags"><span style="color:${color(id)}">${RARITY[it.rarity].name}</span><span>${it.type === 'accessory' ? 'Charm' : it.type}</span></div>
    <p>${esc(it.desc)}</p>
    ${it.stats ? statLines(it, compareTo) : ''}
    ${compareTo ? `<p class="dim">Compared with your ${esc(compareTo.name)}.</p>` : ''}
    ${note}
    <div class="btns">${buttons}</div>`;
}

function inventoryTab() {
  const c = char();
  const slots = EQUIP_SLOTS.map((slot) => {
    const id = c.equipment[slot];
    const on = sel && sel.kind === 'eq' && sel.slot === slot ? 'sel' : '';
    if (!id) return `<div class="eqslot"><div class="cell empty"></div><small>${SLOT_LABEL[slot]}</small></div>`;
    return `<div class="eqslot">${cell(id, 1, { cls: on, data: `data-act="sel-eq" data-slot="${slot}"` })}<small>${SLOT_LABEL[slot]}</small></div>`;
  }).join('');
  const bag = c.inventory.map((s, i) => {
    const on = sel && sel.kind === 'bag' && sel.i === i ? 'sel' : '';
    return cell(s && s.id, s ? s.qty : 0, { cls: on, data: `data-act="sel-bag" data-i="${i}"` });
  }).join('');
  const used = c.inventory.filter(Boolean).length;
  const weapon = !!c.equipment.weapon;
  return `<div class="inv">
    <section class="card eq">
      <h3>EQUIPMENT</h3>
      <div class="eqgrid">${slots}</div>
      <button class="btn wide" data-act="toggle-sword" ${weapon ? '' : 'disabled'}>${c.drawn ? 'Sheathe sword (fight with fists)' : 'Draw sword'}</button>
      <p class="dim">${weapon ? (c.drawn ? 'Sword drawn: sword attacks.' : 'Sword on your back: you fight with fists.') : 'No weapon equipped: you fight with fists.'}</p>
    </section>
    <section class="card bag">
      <h3>BAG <em>${used} / ${BAG_SIZE}</em> <button class="btn tiny" data-act="sort">Sort</button></h3>
      <div class="baggrid">${bag}</div>
    </section>
    <section class="card detail">${detailPanel()}</section>
  </div>`;
}

// ---------- DIVINE ----------

function divineTab() {
  const gods = game.gods;
  const rows = Object.values(GODS).map((g) => `<div class="god">
      <div><b style="color:${g.color}">${g.name}</b> <small>${g.title}</small></div>
      <div class="ibar"><i style="width:${gods.interest[g.id]}%;background:${g.color}"></i></div>
      <small class="dim">Likes: ${esc(g.likes)}</small>
    </div>`).join('');
  const hist = [...gods.history].reverse().slice(0, 40).map((m) =>
    `<div class="hmsg"><b style="color:${m.color}">${esc(m.name)}</b> ${esc(m.text)}</div>`).join('');
  return `<div class="cols two">
    <section class="card">
      <h3>THE GODS' INTEREST</h3>
      ${rows}
      <p class="dim">Gods enjoy different things. The more they like what you do, the more often they speak. Sponsorships and blessings are planned for a later update.</p>
    </section>
    <section class="card">
      <h3>MESSAGE LOG</h3>
      <div class="hist">${hist || '<p class="dim">The Gods have not spoken yet.</p>'}</div>
    </section>
  </div>`;
}

// ---------- Frame ----------

function render() {
  if (!root || !game || !game.char) return;
  const c = char();
  const tabs = [['status', 'STATUS'], ['inventory', 'INVENTORY'], ['divine', 'DIVINE']];
  const body = tab === 'status' ? statusTab() : tab === 'inventory' ? inventoryTab() : divineTab();
  const scroll = root.querySelector('.body');
  const top = scroll ? scroll.scrollTop : 0;
  root.innerHTML = `<div class="box sysbox">
    <header>
      <div class="brand">[ SYSTEM ]</div>
      <nav>${tabs.map(([id, label]) => `<button class="tab ${tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}">${label}${id === 'status' && c.points > 0 ? `<b class="dot">${c.points}</b>` : ''}</button>`).join('')}</nav>
      <button class="x" data-close title="Close (Tab / Esc)">✕</button>
    </header>
    <div class="body">${body}</div>
  </div>`;
  const nb = root.querySelector('.body');
  if (nb) nb.scrollTop = top;
}

function onClick(e) {
  if (e.target.closest('[data-close]')) { systemWindow.close(); return; }
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  const c = char();
  const act = btn.dataset.act;
  const i = Number(btn.dataset.i);
  switch (act) {
    case 'tab': tab = btn.dataset.tab; sel = null; confirmDrop = false; audio.play('click'); break;
    case 'spend':
      if (c.spendPoint(btn.dataset.attr)) audio.play('click');
      break;
    case 'respec': c.respec(); audio.play('equip'); break;
    case 'sel-bag': sel = { kind: 'bag', i }; confirmDrop = false; audio.play('click'); break;
    case 'sel-eq': sel = { kind: 'eq', slot: btn.dataset.slot }; confirmDrop = false; audio.play('click'); break;
    case 'equip':
      if (c.equipFromBag(i)) { audio.play('equip'); game.syncSword(); }
      sel = null;
      break;
    case 'unequip':
      if (c.unequip(btn.dataset.slot)) { audio.play('equip'); game.syncSword(); } else hud.toast('Your bag is full.', '#ff7a7a');
      sel = null;
      break;
    case 'use': {
      const it = c.useAt(i);
      if (it) audio.play('potion'); else hud.toast("You don't need that right now.", '#ffd45a');
      break;
    }
    case 'drop':
      if (!confirmDrop) { confirmDrop = true; break; }
      c.removeAt(i, c.inventory[i] ? c.inventory[i].qty : 1);
      confirmDrop = false;
      sel = null;
      audio.play('close');
      break;
    case 'sort': c.sortBag(); sel = null; audio.play('click'); break;
    case 'toggle-sword': game.toggleSword(); break;
    default: break;
  }
  render();
}

function onChange(e) {
  const c = char();
  if (e.target.id === 'in-name') e.target.value = c.setName(e.target.value);
  if (e.target.id === 'in-age') e.target.value = c.setAge(e.target.value);
}

export const systemWindow = {
  init(g) {
    game = g;
    root = document.getElementById(ID);
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur();
    });
    const refresh = () => {
      if (!windows.isOpen(ID)) return;
      const a = document.activeElement;
      if (a && a.tagName === 'INPUT' && root.contains(a)) return; // don't steal focus while typing
      render();
    };
    bus.on('char-changed', refresh);
    bus.on('inventory-changed', refresh);
    bus.on('god-message', () => { if (tab === 'divine') refresh(); });
  },
  isOpen: () => windows.isOpen(ID),
  open(which) {
    if (!game || !game.char) return;
    if (which) tab = which;
    sel = null;
    confirmDrop = false;
    audio.play('open');
    render();
    windows.show(ID);
  },
  close() {
    if (!windows.isOpen(ID)) return;
    audio.play('close');
    windows.hide(ID);
  },
  toggle() {
    if (windows.isOpen(ID)) this.close(); else this.open();
  },
};
