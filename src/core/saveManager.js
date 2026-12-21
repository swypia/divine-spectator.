import { PLAYER_BASE } from './config.js';

// Save system with versioning and a backup copy.
// Storage: localStorage for now (small data, works offline, works in Capacitor).
// Because everything goes through this file, we can swap to IndexedDB later
// without touching the rest of the game.

const KEY = 'divine_spectator_save';
const BACKUP_KEY = KEY + '_backup';
export const SAVE_VERSION = 2;

export function newSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    player: {
      x: 0,
      z: 0,
      level: PLAYER_BASE.level,
      xp: PLAYER_BASE.xp,
      hp: PLAYER_BASE.maxHp,
      mp: PLAYER_BASE.maxMp,
      stamina: PLAYER_BASE.maxStamina,
    },
    flags: {}, // story/quest flags will live here later
  };
}

// Upgrades old save formats to the current one, so old saves never break.
function migrate(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.version === 1 && data.player) {
    // v1 used 2D pixel positions. The 3D world uses metres, so restart at the centre.
    data.player.x = 0;
    data.player.z = 0;
    data.version = 2;
  }
  return data.version === SAVE_VERSION ? data : null;
}

function isValid(d) {
  const p = d && d.player;
  return !!p && [p.x, p.z, p.level, p.xp, p.hp, p.mp, p.stamina].every(Number.isFinite);
}

function readKey(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = migrate(JSON.parse(raw));
    return isValid(data) ? data : null;
  } catch {
    return null;
  }
}

// Returns the save, falling back to the backup if the main one is damaged.
export function loadSave() {
  return readKey(KEY) || readKey(BACKUP_KEY);
}

export function hasSave() {
  return loadSave() !== null;
}

export function writeSave(data) {
  try {
    const current = localStorage.getItem(KEY);
    if (current) localStorage.setItem(BACKUP_KEY, current); // keep the previous good save
    data.savedAt = Date.now();
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.warn('Save failed', e);
    return false;
  }
}

export function deleteSave() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(BACKUP_KEY);
  } catch {
    /* ignore */
  }
}
