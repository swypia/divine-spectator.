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
  const v = Math.max(0, Math.min(1, ratio)).toFixed(3);
  if (cache[key] !== v) {
    cache[key] = v;
    el.style.width = v * 100 + '%';
  }
}

export const hud = {
  init() {
    els = {
      root: $('hud'), lvl: $('lvl'),
      hpF: $('hp-fill'), hpT: $('hp-txt'),
      mpF: $('mp-fill'), mpT: $('mp-txt'),
      stF: $('st-fill'), stT: $('st-txt'),
      xpF: $('xp-fill'),
      hint: $('hint'), notify: $('notify'), floaters: $('floaters'),
    };
  },

  show(visible) {
    els.root.classList.toggle('hidden', !visible);
  },

  update(s) {
    setText('lvl', els.lvl, `Lv ${s.level}   EXP ${Math.floor(s.xp)} / ${s.xpToNext}`);
    setWidth('hp', els.hpF, s.hp / s.maxHp);
    setWidth('mp', els.mpF, s.mp / s.maxMp);
    setWidth('st', els.stF, s.stamina / s.maxStamina);
    setWidth('xp', els.xpF, s.xp / s.xpToNext);
    setText('hpT', els.hpT, `HP ${Math.ceil(s.hp)} / ${s.maxHp}`);
    setText('mpT', els.mpT, `MP ${Math.ceil(s.mp)} / ${s.maxMp}`);
    setText('stT', els.stT, `STA ${Math.ceil(s.stamina)} / ${s.maxStamina}`);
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

  notify(msg) {
    els.notify.textContent = msg;
    els.notify.classList.remove('show');
    void els.notify.offsetWidth; // restart the fade animation
    els.notify.classList.add('show');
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
