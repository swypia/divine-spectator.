// Keyboard + touch input in one place. The game just asks:
//   input.axis()          movement direction, x/y each from -1 to 1 (y: -1 is "up" on screen)
//   input.sprint          true while the run key/button is held
//   input.consumeAttack() true once per press
export class Input {
  constructor() {
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.sprintTouch = false;
    this._attack = false;
    this._interact = false;
    this._esc = false;
    this.isTouch =
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      navigator.maxTouchPoints > 0;

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        if (e.code === 'Space' || e.code === 'KeyJ') this._attack = true;
        if (e.code === 'KeyE') this._interact = true;
        if (e.code === 'Escape') this._esc = true;
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    this.initTouch();
  }

  get sprint() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.sprintTouch;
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

  consumeAttack() { const v = this._attack; this._attack = false; return v; }
  consumeInteract() { const v = this._interact; this._interact = false; return v; }
  consumeEsc() { const v = this._esc; this._esc = false; return v; }

  reset() {
    this.keys.clear();
    this.touchMove = { x: 0, y: 0 };
    this.sprintTouch = false;
    this._attack = this._interact = this._esc = false;
  }

  initTouch() {
    const $ = (id) => document.getElementById(id);
    const zone = $('stick-zone'), base = $('stick-base'), knob = $('stick-knob');
    const MAX = 60;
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

    const press = (el, onDown, onUp) => {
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
    press($('btn-atk'), () => { this._attack = true; });
    press($('btn-use'), () => { this._interact = true; });
    press($('btn-run'), () => { this.sprintTouch = true; }, () => { this.sprintTouch = false; });
    $('btn-menu').addEventListener('click', () => { this._esc = true; });
  }
}
