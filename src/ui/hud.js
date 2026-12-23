// The on-screen HUD: bars, hints, system messages, floating damage numbers and
// enemy health bars. These are normal web elements laid over the 3D view, which
// keeps the text sharp on any phone screen.
const $ = (id) => document.getElementById(id);
let els = null;
const cache = {};

function setText(key, el, value) {
  if (cache[key] !== value) {
    cache[key] = value;
    el.textContent = value;
  }
}

function setWidth(key, el, ratio) {
  const v = Math.max(0, Math.min(1, ratio || 0)).toFixed(3);
  if (cache[key] !== v) {
    cache[key] = v;
    el.style.width = Number(v) * 100 + '%';
  }
}

export const hud = {
  init() {
    els = {
      root: $('hud'),
      name: $('p-name'), rank: $('p-rank'), lvl: $('p-lvl'),
      hpF: $('hp-fill'), hpT: $('hp-txt'),
      mpF: $('mp-fill'), mpT: $('mp-txt'),
      stF: $('st-fill'), stT: $('st-txt'),
      xpF: $('xp-fill'), xpT: $('xp-txt'),
      hint: $('hint'), notify: $('notify'), floaters: $('floaters'),
      location: $('location'), fps: $('fps'), badge: $('sys-badge'),
      swordLabel: $('sword-label'), atkMode: $('atk-mode'), skillCd: $('skill-cd'),
      hpCount: $('hp-count'), mpCount: $('mp-count'), use: $('btn-use'), toasts: $('toasts'),
    };
  },

  show(visible) {
    els.root.classList.toggle('hidden', !visible);
  },

  // c = Character
  update(c) {
    const s = c.stats;
    setText('name', els.name, c.name);
    setText('rank', els.rank, s.rank);
    setText('lvl', els.lvl, `Lv ${c.level}`);
    setWidth('hp', els.hpF, c.hp / s.maxHp);
    setWidth('mp', els.mpF, c.mp / s.maxMp);
    setWidth('st', els.stF, c.stamina / s.maxStamina);
    setWidth('xp', els.xpF, c.xp / s.xpToNext);
    setText('hpT', els.hpT, `${Math.ceil(c.hp)} / ${s.maxHp}`);
    setText('mpT', els.mpT, `${Math.ceil(c.mp)} / ${s.maxMp}`);
    setText('stT', els.stT, `${Math.ceil(c.stamina)}`);
    setText('xpT', els.xpT, `EXP ${Math.floor(c.xp)} / ${s.xpToNext}`);
    if (cache.points !== c.points) {
      cache.points = c.points;
      els.badge.textContent = c.points > 9 ? '9+' : String(c.points);
      els.badge.classList.toggle('hidden', c.points <= 0);
    }
  },

  setSword(drawn, hasWeapon) {
    setText('swl', els.swordLabel, !hasWeapon ? 'NO SWORD' : drawn ? 'SHEATHE' : 'DRAW');
    setText('atkm', els.atkMode, drawn && hasWeapon ? 'SWORD' : 'FISTS');
  },

  setSkill(ratioLeft) {
    const v = Math.max(0, Math.min(1, ratioLeft)).toFixed(2);
    if (cache.cd !== v) {
      cache.cd = v;
      els.skillCd.style.transform = `scaleY(${v})`;
    }
  },

  setPotions(hp, mp) {
    setText('hpc', els.hpCount, String(hp));
    setText('mpc', els.mpCount, String(mp));
  },

  setUse(visible) {
    if (cache.use === visible) return;
    cache.use = visible;
    els.use.classList.toggle('hidden', !visible);
  },

  setHint(text) {
    if (cache.hint === text) return;
    cache.hint = text;
    if (text) {
      els.hint.textContent = text;
      els.hint.classList.remove('hidden');
    } else {
      els.hint.classList.add('hidden');
    }
  },

  setLocation(text) {
    els.location.textContent = text;
    els.location.classList.remove('show');
    void els.location.offsetWidth;
    els.location.classList.add('show');
  },

  setFps(text) {
    if (text === null) {
      if (cache.fps !== null) { cache.fps = null; els.fps.classList.add('hidden'); }
      return;
    }
    cache.fps = text;
    els.fps.textContent = text;
    els.fps.classList.remove('hidden');
  },

  notify(msg) {
    els.notify.textContent = msg;
    els.notify.classList.remove('show');
    void els.notify.offsetWidth; // restart the fade animation
    els.notify.classList.add('show');
  },

  // A small message near the bottom (e.g. "Bag is full")
  toast(msg, color = '#e8ecff') {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = msg;
    d.style.borderColor = color;
    d.addEventListener('animationend', () => d.remove());
    els.toasts.appendChild(d);
    while (els.toasts.children.length > 3) els.toasts.firstChild.remove();
  },

  floatText(x, y, text, color = '#fff', size = 22) {
    const d = document.createElement('div');
    d.className = 'float';
    d.textContent = text;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    d.style.color = color;
    d.style.fontSize = size + 'px';
    d.addEventListener('animationend', () => d.remove());
    els.floaters.appendChild(d);
  },

  makeBar() {
    const el = document.createElement('div');
    el.className = 'ebar';
    const fill = document.createElement('i');
    el.appendChild(fill);
    els.floaters.appendChild(el);
    return {
      set(ratio) { fill.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%'; },
      place(x, y) { el.style.transform = `translate(${x - 27}px, ${y}px)`; },
      remove() { el.remove(); },
    };
  },

  clearFloaters() {
    if (els) els.floaters.innerHTML = '';
  },
};
