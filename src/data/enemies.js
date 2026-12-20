// Monster definitions. Add a new monster by adding an entry here:
// no game code needs to change for simple enemies.
export const ENEMIES = {
  rift_crawler: {
    id: 'rift_crawler',
    name: 'Rift Crawler',
    rank: 'F',
    hp: 30,
    defense: 2,
    damage: 10, // raw damage before the player's vitality reduces it
    xp: 35,
    speed: 90, // chase speed
    aggroRange: 240, // starts chasing inside this distance
    leashRange: 420, // gives up beyond this distance
    attackRange: 120, // starts a lunge from this distance
    windup: 520, // ms of warning before the lunge (the telegraph)
    lunge: 260, // ms the lunge lasts
    lungeSpeed: 430,
    recover: 800, // ms it is vulnerable and helpless after lunging
    hitRadius: 46,
    displayHeight: 52, // used for health bar and text placement
    bodyRadius: 16,
  },
};
