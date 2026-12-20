// Central place for numbers and names used across the game.
// Changing a value here changes it everywhere.

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

export const WORLD = { width: 2400, height: 2400 };

export const PLAYER_BASE = {
  level: 1,
  xp: 0,
  xpToNext: 100,
  maxHp: 100,
  maxMp: 50,
  maxStamina: 100,
  walkSpeed: 160,
  sprintSpeed: 260,
  sprintDrain: 25, // stamina per second while sprinting
  staminaRegen: 18, // stamina per second when resting
  staminaRegenDelay: 800, // ms to wait after sprinting before regen
  sprintMinToStart: 20, // must have this much stamina to start sprinting again
};

export const COLORS = {
  bg: 0x07060d,
  panel: 0x10102a,
  panelBorder: 0x6f8cff,
  hp: 0xd9435a,
  mp: 0x4a7dff,
  stamina: 0x4fd18b,
  xp: 0xe0b84a,
  text: '#e8ecff',
  textDim: '#8a93c9',
  system: '#7fd0ff',
};

export const FONT = 'Trebuchet MS, Verdana, sans-serif';
