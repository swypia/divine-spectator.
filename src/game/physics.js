import { CELL } from '../core/config.js';
import { isSolid } from './layout.js';

// Tiny collision helpers. Everything is a circle on the ground plane (x, z).

// Pushes `body` out of any circle in `others` it overlaps. Others stay put.
export function pushOut(body, others) {
  for (const o of others) {
    if (o === body) continue;
    const dx = body.x - o.x;
    const dz = body.z - o.z;
    const min = body.r + o.r;
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min) {
      const d = Math.sqrt(d2) || 0.0001;
      const push = min - d;
      body.x += (dx / d) * push;
      body.z += (dz / d) * push;
    }
  }
}

// Pushes two moving bodies apart equally.
export function separate(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const min = a.r + b.r;
  const d2 = dx * dx + dz * dz;
  if (d2 < min * min) {
    const d = Math.sqrt(d2) || 0.0001;
    const push = (min - d) / 2;
    a.x += (dx / d) * push;
    a.z += (dz / d) * push;
    b.x -= (dx / d) * push;
    b.z -= (dz / d) * push;
  }
}

// Keeps a circle out of the solid (wall) cells of the dungeon grid.
// Two passes so corners settle correctly. Returns true if it had to push.
export function pushOutGrid(body, grid) {
  let moved = false;
  for (let pass = 0; pass < 2; pass++) {
    const x0 = Math.floor((body.x - body.r) / CELL), x1 = Math.floor((body.x + body.r) / CELL);
    const y0 = Math.floor((body.z - body.r) / CELL), y1 = Math.floor((body.z + body.r) / CELL);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (!isSolid(cx, cy, grid)) continue;
        const minX = cx * CELL, maxX = minX + CELL, minZ = cy * CELL, maxZ = minZ + CELL;
        const nx = Math.max(minX, Math.min(body.x, maxX));
        const nz = Math.max(minZ, Math.min(body.z, maxZ));
        let dx = body.x - nx, dz = body.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= body.r * body.r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2), push = body.r - d;
          body.x += (dx / d) * push;
          body.z += (dz / d) * push;
        } else {
          // centre is inside the wall cell: leave through the nearest side
          const l = body.x - minX, r = maxX - body.x, t = body.z - minZ, b = maxZ - body.z;
          const m = Math.min(l, r, t, b);
          if (m === l) body.x = minX - body.r;
          else if (m === r) body.x = maxX + body.r;
          else if (m === t) body.z = minZ - body.r;
          else body.z = maxZ + body.r;
        }
        moved = true;
      }
    }
  }
  return moved;
}

// True if a straight line between two points passes through no wall (used for enemy sight)
export function lineClear(ax, az, bx, bz, grid) {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.ceil(dist / (CELL * 0.5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isSolid(Math.floor((ax + (bx - ax) * t) / CELL), Math.floor((az + (bz - az) * t) / CELL), grid)) return false;
  }
  return true;
}
