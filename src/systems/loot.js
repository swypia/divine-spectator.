import { ITEMS } from '../data/items.js';

// Rolls what an enemy drops, using the `loot` table in src/data/enemies.js.
// Each entry is rolled separately: { id, chance (0-1), min, max }.
export function rollLoot(def, rand = Math.random) {
  const drops = [];
  for (const entry of def.loot || []) {
    if (!ITEMS[entry.id]) continue;
    if (rand() < entry.chance) {
      const min = entry.min || 1, max = entry.max || min;
      drops.push({ id: entry.id, qty: min + Math.floor(rand() * (max - min + 1)) });
    }
  }
  return drops;
}

export const isRare = (id) => ITEMS[id] && ['rare', 'epic', 'legendary', 'mythical', 'divine'].includes(ITEMS[id].rarity);
