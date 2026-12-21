// Monster definitions. Distances are in metres, times in milliseconds.
// Add a new monster by adding an entry here.
export const ENEMIES = {
  rift_crawler: {
    id: 'rift_crawler',
    name: 'Rift Crawler',
    rank: 'F',
    model: 'monster', // loads public/models/monster.glb if present
    hp: 30,
    defense: 2,
    damage: 10, // raw damage before the player's vitality reduces it
    xp: 35,
    speed: 2.3, // chase speed
    aggroRange: 8, // starts chasing inside this distance
    leashRange: 14, // gives up beyond this distance
    attackRange: 2.8, // starts a lunge from this distance
    windup: 520, // ms of warning before the lunge (the telegraph)
    lunge: 260, // ms the lunge lasts
    lungeSpeed: 9,
    recover: 800, // ms it is vulnerable and helpless after lunging
    hitRadius: 1.3,
    bodyRadius: 0.5,
    height: 1.3, // visual height; real models are scaled to this
  },
};
