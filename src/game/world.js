import * as THREE from 'three';
import { WORLD } from '../core/config.js';

// Small seeded random generator so the map is identical every run.
export function rng(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Dark stone floor with cracks and a faint glowing rune, drawn once onto a canvas.
function makeFloorTexture() {
  const S = 512, H = S / 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const r = rng(7);
  g.fillStyle = '#0b0b16';
  g.fillRect(0, 0, S, S);
  const shades = ['#171830', '#1b1c38', '#15162c', '#1a1b36'];

  for (let i = 0; i < 4; i++) {
    const sx = (i % 2) * H, sy = Math.floor(i / 2) * H;
    g.fillStyle = shades[i];
    g.fillRect(sx + 4, sy + 4, H - 8, H - 8);
    g.strokeStyle = 'rgba(70,76,150,0.35)';
    g.lineWidth = 2;
    g.strokeRect(sx + 5, sy + 5, H - 10, H - 10);
    for (let n = 0; n < 70; n++) {
      g.fillStyle = r() > 0.5 ? 'rgba(90,96,190,0.16)' : 'rgba(0,0,0,0.25)';
      g.fillRect(sx + 10 + r() * (H - 24), sy + 10 + r() * (H - 24), 1 + r() * 4, 1 + r() * 4);
    }
    if (i !== 3) {
      let x = sx + 40 + r() * (H - 80), y = sy + 30 + r() * 40;
      g.strokeStyle = 'rgba(4,4,10,0.85)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x = Math.min(sx + H - 14, Math.max(sx + 14, x + (r() - 0.5) * 50));
        y = Math.min(sy + H - 14, Math.max(sy + 14, y + 14 + r() * 24));
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  const cx = H + H / 2, cy = H + H / 2;
  g.strokeStyle = 'rgba(74,125,255,0.4)';
  g.lineWidth = 3;
  g.beginPath(); g.arc(cx, cy, 56, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(cx - 56, cy); g.lineTo(cx + 56, cy); g.moveTo(cx, cy - 56); g.lineTo(cx, cy + 56); g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set((WORLD.half * 2) / 6, (WORLD.half * 2) / 6); // each tile covers 6 metres
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Builds the static world: floor, boundary walls, pillars, shrine.
// Returns the list of solid circles (for collisions) and the shrine position.
export function buildWorld(scene) {
  const size = WORLD.half * 2;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ map: makeFloorTexture(), roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Boundary walls
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x14142a, roughness: 1, flatShading: true });
  const walls = [
    [size + 4, 0, -WORLD.half - 1, size + 4, 2],
    [size + 4, 0, WORLD.half + 1, size + 4, 2],
    [2, -WORLD.half - 1, 0, 2, size + 4],
    [2, WORLD.half + 1, 0, 2, size + 4],
  ];
  for (const [w, x, z, , d] of walls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 4, d), wallMat);
    m.position.set(x, 2, z);
    m.castShadow = true;
    scene.add(m);
  }

  const obstacles = [];
  const shrine = { x: 3.5, z: -1.5 };
  const random = rng(1234);

  // Pillars
  const gBase = new THREE.BoxGeometry(1.5, 0.35, 1.5);
  const gCol = new THREE.CylinderGeometry(0.5, 0.58, 2.9, 8);
  const gCap = new THREE.BoxGeometry(1.25, 0.3, 1.25);
  const gRune = new THREE.PlaneGeometry(0.22, 1.1);
  const stone = new THREE.MeshStandardMaterial({ color: 0x4a4a7a, roughness: 0.85, flatShading: true });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x33335c, roughness: 0.9, flatShading: true });
  const runeMat = new THREE.MeshBasicMaterial({ color: 0x6f8cff });

  let tries = 0;
  while (obstacles.length < 38 && tries++ < 500) {
    const x = (random() * 2 - 1) * (WORLD.half - 3);
    const z = (random() * 2 - 1) * (WORLD.half - 3);
    if (Math.hypot(x, z) < 7) continue; // keep the spawn clear
    if (Math.hypot(x - shrine.x, z - shrine.z) < 4) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < 3)) continue;

    const p = new THREE.Group();
    p.position.set(x, 0, z);
    const base = new THREE.Mesh(gBase, stoneDark); base.position.y = 0.175;
    const col = new THREE.Mesh(gCol, stone); col.position.y = 1.8;
    const cap = new THREE.Mesh(gCap, stoneDark); cap.position.y = 3.4;
    const rune = new THREE.Mesh(gRune, runeMat); rune.position.set(0, 1.9, 0.57);
    for (const m of [base, col, cap]) { m.castShadow = true; m.receiveShadow = true; }
    p.add(base, col, cap, rune);
    p.rotation.y = random() * 0.4 - 0.2;
    scene.add(p);
    obstacles.push({ x, z, r: 0.75 });
  }

  // Shrine: stepped base with a floating golden orb and a warm light
  const sg = new THREE.Group();
  sg.position.set(shrine.x, 0, shrine.z);
  const sMat = new THREE.MeshStandardMaterial({ color: 0x3d3d6b, roughness: 0.85, flatShading: true });
  const s1 = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.15, 0.3, 8), sMat); s1.position.y = 0.15;
  const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 0.5, 8), sMat); s2.position.y = 0.55;
  const s3 = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 0.8, 8), sMat); s3.position.y = 1.2;
  for (const m of [s1, s2, s3]) { m.castShadow = true; m.receiveShadow = true; }
  const orb = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 1),
    new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffc23a, emissiveIntensity: 1.4, flatShading: true }),
  );
  orb.position.y = 2.1;
  const light = new THREE.PointLight(0xffc860, 14, 9, 1.6);
  light.position.y = 2.1;
  sg.add(s1, s2, s3, orb, light);
  scene.add(sg);
  obstacles.push({ x: shrine.x, z: shrine.z, r: 0.95 });

  return {
    obstacles,
    shrine,
    update(timeSec) {
      orb.position.y = 2.1 + Math.sin(timeSec * 2) * 0.12;
      orb.rotation.y = timeSec * 0.9;
      light.intensity = 13 + Math.sin(timeSec * 3.1) * 1.5;
    },
  };
}
