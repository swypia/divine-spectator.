// Central place for numbers used across the game. All distances are in metres.
// Changing a value here changes it everywhere.

export const CELL = 2; // size of one dungeon grid cell in metres

export const PLAYER_BASE = {
  walkSpeed: 2.7, // joystick pushed partway (or a gentle tilt)
  jogSpeed: 4.4, // joystick pushed all the way

  sprintSpeed: 6.2,
  sprintDrain: 22, // stamina per second while sprinting
  staminaRegen: 20, // stamina per second when resting
  staminaRegenDelay: 700, // ms to wait after sprinting/attacking before regen
  sprintMinToStart: 15, // must have this much stamina to start sprinting again
  radius: 0.38, // body size for collisions
  height: 1.8,
};

// Albion-style camera: fixed angle looking down at the world from the south.
export const CAMERA = {
  fov: 32,
  pitchDeg: 52, // 90 = straight down, 0 = flat. Albion sits around 50-60.
  distance: 17,
};

export const SAVE_VERSION = 3;
