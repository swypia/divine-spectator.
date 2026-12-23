// Monster definitions. Distances are in metres, times in milliseconds.
// Add a new monster by adding an entry here.
//
// kind 'crawler' = four-legged beast (built from shapes, or monster.glb if you add one)
// kind 'humanoid' = skeleton warrior built on the hero's rig (real skeleton animations)
export const ENEMIES = {
  rift_crawler: {
    id: 'rift_crawler',
    name: 'Rift Crawler',
    rank: 'F',
    kind: 'crawler',
    model: 'monster', // loads public/models/monster.glb if present
    hp: 32,
    defense: 2,
    damage: 10, // raw damage before the player's defense reduces it
    xp: 30,
    speed: 2.5,
    aggroRange: 8,
    leashRange: 15,
    attackRange: 2.8,
    windup: 520, // ms of warning before the strike (the telegraph)
    lunge: 260,
    lungeSpeed: 9,
    recover: 800, // ms it is helpless afterwards
    hitRadius: 1.3,
    bodyRadius: 0.5,
    height: 1.3,
    loot: [
      { id: 'crawler_fang', chance: 0.6, min: 1, max: 2 },
      { id: 'health_potion', chance: 0.12 },
      { id: 'mana_crystal', chance: 0.08 },
      { id: 'leather_gloves', chance: 0.04 },
    ],
  },
  hollow_warrior: {
    id: 'hollow_warrior',
    name: 'Hollow Warrior',
    rank: 'E',
    kind: 'humanoid',
    hp: 62,
    defense: 5,
    damage: 17,
    xp: 60,
    speed: 2.1,
    aggroRange: 9,
    leashRange: 16,
    attackRange: 2.4,
    windup: 650,
    lunge: 340,
    lungeSpeed: 5.5,
    recover: 900,
    hitRadius: 1.7,
    hitDelay: 140, // ms into the strike before the blade connects
    bodyRadius: 0.45,
    height: 1.85,
    loot: [
      { id: 'hollow_bone', chance: 0.7, min: 1, max: 2 },
      { id: 'health_potion', chance: 0.18 },
      { id: 'mana_potion', chance: 0.12 },
      { id: 'bone_cap', chance: 0.06 },
      { id: 'hunter_blade', chance: 0.05 },
      { id: 'reinforced_coat', chance: 0.04 },
      { id: 'swiftstep_boots', chance: 0.04 },
      { id: 'crystal_pendant', chance: 0.04 },
      { id: 'shadow_hood', chance: 0.015 },
      { id: 'rift_edge', chance: 0.012 },
      { id: 'gods_favor', chance: 0.005 },
    ],
  },
};
