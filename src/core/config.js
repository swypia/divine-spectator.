// Central place for numbers used across the game. All distances are in metres.
// Changing a value here changes it everywhere.

export const WORLD = { half: 38 }; // the arena is 76 x 76 metres, centred on (0, 0)

export const PLAYER_BASE = {
  level: 1,
  xp: 0,
  maxHp: 100,
  maxMp: 50,
  maxStamina: 100,
  walkSpeed: 3.6,
  sprintSpeed: 6.0,
  sprintDrain: 25, // stamina per second while sprinting
  staminaRegen: 18, // stamina per second when resting
  staminaRegenDelay: 800, // ms to wait after sprinting before regen
  sprintMinToStart: 20, // must have this much stamina to start sprinting again
  radius: 0.38, // body size for collisions
  height: 1.8,
};

// Albion-style camera: fixed angle looking down at the world from the south.
export const CAMERA = {
  fov: 32,
  pitchDeg: 54, // 90 = straight down, 0 = flat. Albion sits around 50-60.
  distance: 19,
};

export const ATTACK_ANIM_MS = 300; // length of the player's sword swing
