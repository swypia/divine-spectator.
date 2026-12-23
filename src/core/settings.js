// Player settings (graphics, audio, gameplay). Stored separately from the save file,
// so deleting a save never resets your settings.

const KEY = 'divine_spectator_settings';

export const QUALITY = {
  low: { label: 'Low', pixelRatio: 1, shadowMap: 0, lights: 2, particles: 60 },
  medium: { label: 'Medium', pixelRatio: 1.25, shadowMap: 1024, lights: 3, particles: 140 },
  high: { label: 'High', pixelRatio: 2, shadowMap: 2048, lights: 4, particles: 260 },
};

const DEFAULTS = {
  quality: 'medium',
  shadows: true,
  particles: true,
  fps: false,
  shake: true,
  damageNumbers: true,
  autoAim: true,
  chat: true,
  master: 0.8,
  music: 0.5,
  sfx: 0.8,
};

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const out = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) {
      if (typeof raw[k] === typeof DEFAULTS[k]) out[k] = raw[k];
    }
    if (!QUALITY[out.quality]) out.quality = DEFAULTS.quality;
    for (const k of ['master', 'music', 'sfx']) out[k] = Math.max(0, Math.min(1, out[k]));
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = load();
const listeners = new Set();

export function setSetting(key, value) {
  if (!(key in DEFAULTS)) return;
  settings[key] = value;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable: setting still applies for this session */
  }
  for (const fn of [...listeners]) fn(key, value);
}

export function onSettingChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function currentQuality() {
  return QUALITY[settings.quality] || QUALITY.medium;
}
