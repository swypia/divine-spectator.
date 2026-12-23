// Every item in the game. To add a new item, add an entry here (and put it in a loot table
// in src/systems/loot.js if enemies should drop it).
//
// type: weapon | head | chest | hands | feet | accessory | consumable | material
// stats (equipment only): weaponDmg, def, hp, mp, str, agi, vit, int, per, wis
// use (consumables only): { hp, mp }

export const RARITY = {
  common: { name: 'Common', color: '#b8b8c4', order: 0 },
  uncommon: { name: 'Uncommon', color: '#5fd16f', order: 1 },
  rare: { name: 'Rare', color: '#4aa8ff', order: 2 },
  epic: { name: 'Epic', color: '#b66bff', order: 3 },
  legendary: { name: 'Legendary', color: '#ffb23d', order: 4 },
  mythical: { name: 'Mythical', color: '#ff5a7a', order: 5 },
  divine: { name: 'Divine', color: '#fff2a8', order: 6 },
};

export const SLOT_LABEL = {
  weapon: 'Weapon', head: 'Head', chest: 'Chest', hands: 'Hands', feet: 'Feet', accessory: 'Charm',
};

export const EQUIP_SLOTS = ['weapon', 'head', 'chest', 'hands', 'feet', 'accessory'];

export const ITEMS = {
  // ---- Weapons ----
  iron_sword: {
    id: 'iron_sword', name: 'Hunter\'s Iron Sword', type: 'weapon', rarity: 'common', glyph: 'SW',
    desc: 'A plain sword issued to every new Hunter. Reliable.', stats: { weaponDmg: 9 }, value: 20,
  },
  hunter_blade: {
    id: 'hunter_blade', name: 'Hunter Blade', type: 'weapon', rarity: 'uncommon', glyph: 'SW',
    desc: 'Folded steel with a clean edge.', stats: { weaponDmg: 15, agi: 1 }, value: 90,
  },
  rift_edge: {
    id: 'rift_edge', name: 'Riftedge', type: 'weapon', rarity: 'rare', glyph: 'SW',
    desc: 'The blade hums faintly, as if it remembers the Rift.', stats: { weaponDmg: 24, str: 2, int: 1 }, value: 260,
  },
  // ---- Armor ----
  hunter_coat: {
    id: 'hunter_coat', name: 'Hunter\'s Coat', type: 'chest', rarity: 'common', glyph: 'CT',
    desc: 'A dark coat with a crimson scarf.', stats: { def: 3, hp: 10 }, value: 15,
  },
  scuffed_boots: {
    id: 'scuffed_boots', name: 'Scuffed Boots', type: 'feet', rarity: 'common', glyph: 'BT',
    desc: 'Worn, but they still run.', stats: { def: 1 }, value: 8,
  },
  reinforced_coat: {
    id: 'reinforced_coat', name: 'Reinforced Coat', type: 'chest', rarity: 'uncommon', glyph: 'CT',
    desc: 'Plates sewn into the lining.', stats: { def: 7, hp: 25 }, value: 110,
  },
  bone_cap: {
    id: 'bone_cap', name: 'Bone Cap', type: 'head', rarity: 'common', glyph: 'HD',
    desc: 'Carved from a Hollow Warrior\'s skull. Grim, but sturdy.', stats: { def: 2, per: 1 }, value: 25,
  },
  shadow_hood: {
    id: 'shadow_hood', name: 'Shadow Hood', type: 'head', rarity: 'rare', glyph: 'HD',
    desc: 'Lets you slip out of sight.', stats: { def: 3, agi: 2, per: 2 }, value: 200,
  },
  leather_gloves: {
    id: 'leather_gloves', name: 'Leather Gloves', type: 'hands', rarity: 'common', glyph: 'GL',
    desc: 'Good grip.', stats: { def: 1, str: 1 }, value: 20,
  },
  swiftstep_boots: {
    id: 'swiftstep_boots', name: 'Swiftstep Boots', type: 'feet', rarity: 'uncommon', glyph: 'BT',
    desc: 'Light as a whisper.', stats: { def: 2, agi: 3 }, value: 120,
  },
  crystal_pendant: {
    id: 'crystal_pendant', name: 'Crystal Pendant', type: 'accessory', rarity: 'uncommon', glyph: 'CH',
    desc: 'A shard of mana crystal on a cord.', stats: { mp: 20, int: 2 }, value: 100,
  },
  gods_favor: {
    id: 'gods_favor', name: 'Token of Favor', type: 'accessory', rarity: 'epic', glyph: 'CH',
    desc: 'Warm to the touch. Someone up there likes you.', stats: { wis: 3, per: 3, hp: 20 }, value: 500,
  },
  // ---- Consumables ----
  health_potion: {
    id: 'health_potion', name: 'Health Potion', type: 'consumable', rarity: 'common', glyph: 'HP',
    desc: 'Restores 50 HP.', use: { hp: 50 }, stack: 20, value: 25,
  },
  greater_health_potion: {
    id: 'greater_health_potion', name: 'Greater Health Potion', type: 'consumable', rarity: 'uncommon', glyph: 'HP',
    desc: 'Restores 120 HP.', use: { hp: 120 }, stack: 20, value: 70,
  },
  mana_potion: {
    id: 'mana_potion', name: 'Mana Potion', type: 'consumable', rarity: 'common', glyph: 'MP',
    desc: 'Restores 30 MP.', use: { mp: 30 }, stack: 20, value: 25,
  },
  // ---- Materials ----
  crawler_fang: {
    id: 'crawler_fang', name: 'Crawler Fang', type: 'material', rarity: 'common', glyph: 'FG',
    desc: 'Crafting material. (Crafting is planned for a later update.)', stack: 99, value: 6,
  },
  mana_crystal: {
    id: 'mana_crystal', name: 'Mana Crystal', type: 'material', rarity: 'uncommon', glyph: 'CR',
    desc: 'Crafting material. (Crafting is planned for a later update.)', stack: 99, value: 20,
  },
  hollow_bone: {
    id: 'hollow_bone', name: 'Hollow Bone', type: 'material', rarity: 'common', glyph: 'BN',
    desc: 'Crafting material. (Crafting is planned for a later update.)', stack: 99, value: 8,
  },
};

export const isEquipment = (item) => !!item && EQUIP_SLOTS.includes(item.type);

export const STAT_LABEL = {
  weaponDmg: 'Weapon DMG', def: 'Defense', hp: 'Max HP', mp: 'Max MP',
  str: 'STR', agi: 'AGI', vit: 'VIT', int: 'INT', per: 'PER', wis: 'WIS',
};
