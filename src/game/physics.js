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

export function clampToWorld(body, half) {
  const m = half - body.r;
  body.x = Math.max(-m, Math.min(m, body.x));
  body.z = Math.max(-m, Math.min(m, body.z));
}
