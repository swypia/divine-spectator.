// Keyboard + mouse + touch input in one place. The game just asks:
//   input.axis()        movement direction, x/y each -1..1 (y: -1 is "up" on screen)
//   input.sprint        true while the run key/button is held
//   input.attackHeld    true while attack is held (the game repeats swings)
//   input.consume(name) true once per press: 'attack' 'skill' 'sword' 'use' 'hp' 'mp' 'system' 'esc'
const KEY_ACTIONS = {
  Space: 'attack', KeyJ: 'attack', KeyF: 'skill', KeyQ: 'sword', KeyE: 'use',
  Digit1: 'hp', Digit2: 'mp', Tab: 'system', KeyI: 'system', Escape: 'esc',
};

export class Input {
  constructor() {
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.sprintTouch = false;
    this.attackTouch = false;
    this.mouseAttack = false;
    this.queue = new Set();
    this.isTouch =
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      navigator.maxTouchPoints > 0;

    const typing = (e) => {
      const t = e.target && e.target.tagName;
      return t === 'INPUT' || t === 'TEXTAREA';
    };

    window.addEventListener('keydown', (e) => {
      if (typing(e)) return; // typing a name: don't move the hero
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      const act = KEY_ACTIONS[e.code];
      if (act && !e.repeat) this.queue.add(act);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    this.initMouse();
    this.initTouch();
  }

  get sprint() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.sprintTouch;
  }

  get attackHeld() {
    return this.keys.has('Space') || this.keys.has('KeyJ') || this.mouseAttack || this.attackTouch;
  }

  axis() {
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    if (this.touchMove.x || this.touchMove.y) return this.touchMove;
    return { x, y };
  }

  consume(name) {
    const v = this.queue.has(name);
    this.queue.delete(name);
    return v;
  }

  // Lets on-screen buttons (S, menu...) feed the same queue
  press(name) {
    this.queue.add(name);
  }

  reset() {
    this.keys.clear();
    this.touchMove = { x: 0, y: 0 };
    this.sprintTouch = this.attackTouch = this.mouseAttack = false;
    this.queue.clear();
  }

  initMouse() {
    const canvas = document.getElementById('view');
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.mouseAttack = true;
        this.queue.add('attack');
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse') this.mouseAttack = false;
    });
  }

  initTouch() {
    const $ = (id) => document.getElementById(id);
    const zone = $('stick-zone'), base = $('stick-base'), knob = $('stick-knob');
    const MAX = 58;
    let pid = null, bx = 0, by = 0;

    zone.addEventListener('pointerdown', (e) => {
      if (pid !== null) return;
      pid = e.pointerId;
      zone.setPointerCapture(pid);
      bx = e.clientX;
      by = e.clientY;
      base.style.display = 'block';
      base.style.left = bx + 'px';
      base.style.top = by + 'px';
      knob.style.transform = 'translate(0px, 0px)';
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      let dx = e.clientX - bx, dy = e.clientY - by;
      const d = Math.hypot(dx, dy);
      if (d > MAX) { dx = (dx / d) * MAX; dy = (dy / d) * MAX; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchMove = d < 8 ? { x: 0, y: 0 } : { x: dx / MAX, y: dy / MAX };
    });
    const release = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      base.style.display = 'none';
      this.touchMove = { x: 0, y: 0 };
    };
    zone.addEventListener('pointerup', release);
    zone.addEventListener('pointercancel', release);

    const bind = (id, onDown, onUp) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.classList.add('pressed');
        onDown();
      });
      const up = () => {
        el.classList.remove('pressed');
        if (onUp) onUp();
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('pointercancel', up);
    };
    bind('btn-atk', () => { this.attackTouch = true; this.queue.add('attack'); }, () => { this.attackTouch = false; });
    bind('btn-skill', () => this.queue.add('skill'));
    bind('btn-sword', () => this.queue.add('sword'));
    bind('btn-use', () => this.queue.add('use'));
    bind('btn-hp', () => this.queue.add('hp'));
    bind('btn-mp', () => this.queue.add('mp'));
    bind('btn-run', () => { this.sprintTouch = true; }, () => { this.sprintTouch = false; });
  }
}
