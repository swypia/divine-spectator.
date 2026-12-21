// All the maths for stats, leveling and damage lives here.
// Keeping it in one file makes balancing easy: change a number, the whole game follows.
// Distances are in metres.

export const COMBAT = {
  attackRange: 2.2,
  attackHalfArc: 1.1, // radians each side of the aim direction (about 63 degrees)
  attackCooldown: 450, // ms
  attackStaminaCost: 8,
  autoAimRange: 3.6, // swing snaps to the nearest enemy inside this distance
  invulnMs: 700, // brief protection after being hit
  regenDelayMs: 4000, // out-of-combat time before HP slowly regenerates
  regenPerSec: 2,
  defeatXpLossPct: 0.25, // defeat penalty: lose this share of current EXP
};

// EXP needed to go from `level` to `level + 1`. Grows 40% per level.
export function xpToNext(level) {
  return Math.round(100 * Math.pow(1.4, level - 1));
}

// Until the stat-point system arrives (Stage 3), each level gives fixed gains.
export function applyLevelStats(s) {
  const l = s.level;
  s.maxHp = 100 + (l - 1) * 10;
  s.strength = 10 + (l - 1);
  s.vitality = 10 + (l - 1);
  s.perception = 10;
  s.xpToNext = xpToNext(l);
}

// Damage the player deals.
// Strength raises damage; Perception raises crit chance; enemy defense subtracts.
export function calcPlayerDamage(s, enemyDef) {
  const base = 6 + s.strength * 0.6;
  const variance = 0.9 + Math.random() * 0.2;
  const critChance = 0.05 + s.perception * 0.003;
  const crit = Math.random() < critChance;
  const raw = base * variance * (crit ? 1.5 : 1) - enemyDef.defense;
  return { amount: Math.max(1, Math.round(raw)), crit };
}

// Damage the player takes. Vitality reduces it (1% per point, capped at 50%).
export function calcDamageTaken(s, raw) {
  const reduction = Math.min(0.5, s.vitality * 0.01);
  return Math.max(1, Math.round(raw * (1 - reduction)));
}
