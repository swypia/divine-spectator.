import { CELL } from '../core/config.js';
import { rng } from '../core/util.js';

// The dungeon map as plain data (no graphics). One grid cell = CELL metres.
// Rooms and corridors are rectangles in cell units: x, y (top-left), w, h.
// To change the dungeon, edit the lists below.

export const W = 64;
export const H = 52;

export const ROOMS = [
  { id: 'A', name: 'Entrance Hall', x: 24, y: 38, w: 16, h: 10, safe: true },
  { id: 'B', name: 'The Crossing', x: 24, y: 24, w: 16, h: 10 },
  { id: 'C', name: 'West Crypt', x: 4, y: 26, w: 14, h: 14, crystal: 0x45e0ff },
  { id: 'D', name: 'East Crypt', x: 46, y: 26, w: 14, h: 14, crystal: 0xb86bff },
  { id: 'E', name: 'Fallen Barracks', x: 4, y: 6, w: 16, h: 12 },
  { id: 'F', name: 'Ritual Chamber', x: 44, y: 6, w: 16, h: 12 },
  { id: 'G', name: 'Throne of Ruin', x: 22, y: 2, w: 20, h: 14 },
];

export const CORRIDORS = [
  { x: 30, y: 34, w: 4, h: 4 }, // A-B
  { x: 18, y: 29, w: 6, h: 4 }, // B-C
  { x: 40, y: 29, w: 6, h: 4 }, // B-D
  { x: 30, y: 16, w: 4, h: 8 }, // B-G
  { x: 8, y: 18, w: 4, h: 8 }, // C-E
  { x: 50, y: 18, w: 4, h: 8 }, // D-F
  { x: 20, y: 8, w: 2, h: 4 }, // E-G
  { x: 42, y: 8, w: 2, h: 4 }, // G-F
];

export function buildGrid() {
  const grid = new Uint8Array(W * H); // 1 = floor, 0 = solid
  const fill = (r) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) grid[y * W + x] = 1;
  };
  ROOMS.forEach(fill);
  CORRIDORS.forEach(fill);
  return grid;
}

export const GRID = buildGrid();

export function isFloor(cx, cy, grid = GRID) {
  return cx >= 0 && cy >= 0 && cx < W && cy < H && grid[cy * W + cx] === 1;
}
export const isSolid = (cx, cy, grid = GRID) => !isFloor(cx, cy, grid);

// Position inside a room, by fractions 0-1 of its width/height. Returns metres.
export function inRoom(id, fx, fy) {
  const r = ROOMS.find((q) => q.id === id);
  return { x: (r.x + r.w * fx) * CELL, z: (r.y + r.h * fy) * CELL };
}

export function roomAt(x, z) {
  const cx = Math.floor(x / CELL), cy = Math.floor(z / CELL);
  for (const r of ROOMS) {
    if (cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h) return r;
  }
  return null;
}

export const PLAYER_SPAWN = inRoom('A', 0.5, 0.72);
export const SHRINE = { ...inRoom('A', 0.18, 0.3), r: 0.9 };

// Pillars (solid circles). [room, fx, fy]
const PILLAR_PLAN = [
  ['A', 0.12, 0.3], ['A', 0.88, 0.3],
  ['B', 0.2, 0.25], ['B', 0.8, 0.25], ['B', 0.2, 0.75], ['B', 0.8, 0.75],
  ['C', 0.3, 0.55], ['C', 0.7, 0.55],
  ['D', 0.3, 0.55], ['D', 0.7, 0.55],
  ['E', 0.25, 0.3], ['E', 0.75, 0.3], ['E', 0.25, 0.75], ['E', 0.75, 0.75],
  ['F', 0.18, 0.22], ['F', 0.82, 0.22], ['F', 0.18, 0.8], ['F', 0.82, 0.8],
  ['G', 0.12, 0.3], ['G', 0.88, 0.3], ['G', 0.12, 0.75], ['G', 0.88, 0.75],
];
export const PILLARS = PILLAR_PLAN.map(([id, fx, fy]) => ({ ...inRoom(id, fx, fy), r: 0.62 }));

// Enemies per room
const SPAWN_PLAN = [
  ['B', 'rift_crawler', 2],
  ['C', 'rift_crawler', 3],
  ['D', 'rift_crawler', 2], ['D', 'hollow_warrior', 1],
  ['E', 'hollow_warrior', 3],
  ['F', 'hollow_warrior', 1], ['F', 'rift_crawler', 2],
  ['G', 'hollow_warrior', 3],
];

// Same layout every time (seeded), so each room always has the same kind of monsters
export function buildSpawns(seed = 2024) {
  const rand = rng(seed);
  const out = [];
  for (const [id, kind, n] of SPAWN_PLAN) {
    const room = ROOMS.find((r) => r.id === id);
    let placed = 0, tries = 0;
    while (placed < n && tries++ < 300) {
      const x = (room.x + 2 + rand() * (room.w - 4)) * CELL;
      const z = (room.y + 2 + rand() * (room.h - 4)) * CELL;
      if (PILLARS.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6)) continue;
      if (out.some((s) => Math.hypot(s.x - x, s.z - z) < 4)) continue;
      out.push({ room: id, kind, x, z });
      placed++;
    }
  }
  return out;
}
export const SPAWNS = buildSpawns();
