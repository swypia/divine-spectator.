import { SAVE_VERSION } from './config.js';
import { Character } from '../systems/character.js';

// Save system with versioning and a backup copy.
// Storage: localStorage for now (small data, works offline, works in Capacitor).
// Everything goes through this file, so we can swap to IndexedDB later.
//
// v3 layout: { version, savedAt, player:{x,z}, character:{...}, godInterest:{...}, flags }

const KEY = 'divine_spectator_save';
const BACKUP_KEY = KEY + '_backup';
export { SAVE_VERSION };

export function newSave() {
  const c = Character.fresh();
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    player: { x: null, z: null }, // null = spawn at the dungeon entrance
    character: c.serialize(),
    godInterest: {},
    flags: {},
  };
}

// Upgrades old save formats to the current one, so old saves never break.
export function migrate(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.version === 1 && data.player) {
    data.player.x = 0;
    data.player.z = 0;
    data.version = 2;
  }
  if (data.version === 2 && data.player) {
    // v2 had only level/xp/hp. Convert to the new character sheet.
    const p = data.player;
    const level = Math.max(1, Math.floor(p.level) || 1);
    const fresh = Character.fresh().serialize();
    fresh.level = level;
    fresh.xp = Number.isFinite(p.xp) ? p.xp : 0;
    fresh.points = (level - 1) * 5;
    data = {
      version: 3,
      savedAt: data.savedAt || Date.now(),
      player: { x: null, z: null }, // the old arena is gone: start at the entrance
      character: fresh,
      godInterest: {},
      flags: data.flags || {},
    };
  }
  return data.version === SAVE_VERSION ? data : null;
}

function isValid(d) {
  return !!d && !!d.player && !!d.character && typeof d.character === 'object';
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

export function loadSave() {
  return readKey(KEY) || readKey(BACKUP_KEY);
}

export function hasSave() {
  return loadSave() !== null;
}

export function writeSave(data) {
  try {
    const current = localStorage.getItem(KEY);
    if (current) localStorage.setItem(BACKUP_KEY, current);
    data.savedAt = Date.now();
    data.version = SAVE_VERSION;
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
