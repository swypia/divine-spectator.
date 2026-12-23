// Small shared helpers.

// Turns angle `a` toward angle `b` by fraction `t`, taking the short way round.
export function lerpAngle(a, b, t) {
  const d = wrapAngle(b - a);
  return a + d * t;
}

export function wrapAngle(a) {
  return ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Small seeded random generator so layouts are identical every run.
export function rng(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];

// Escapes text so player-typed names can never break the page.
export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
