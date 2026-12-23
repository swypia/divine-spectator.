import * as THREE from 'three';
import { CELL } from '../core/config.js';
import { rng } from '../core/util.js';
import {
  W, H, ROOMS, GRID, isFloor, inRoom, roomAt, PILLARS, SHRINE,
} from './layout.js';
import {
  brickTexture, slabTexture, runeTexture, glowTexture, bannerTexture,
} from '../art/textures.js';

// Builds the 3D dungeon from the map in layout.js: stone floors, brick walls, pillars,
// torches, crystals, banners, a throne, magic circles, dust and fog. Everything is made
// from code, so there are no image or model files to download.

let TEX = null;
function textures() {
  if (!TEX) {
    const brick = brickTexture();
    const withRepeat = (rx, ry) => {
      const t = brick.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return t;
    };
    TEX = {
      slabA: slabTexture(false),
      slabB: slabTexture(true),
      brickLow: withRepeat(1, 0.6),
      brickTall: withRepeat(1, 2.2),
      brickPillar: withRepeat(1.5, 2.2),
      rune: { cyan: runeTexture('#7fe9ff'), pink: runeTexture('#ff5acb'), red: runeTexture('#ff6b4a') },
      glow: glowTexture(),
      bannerRed: bannerTexture('#7a1020'),
      bannerPurple: bannerTexture('#42206e'),
    };
  }
  return TEX;
}

const ROOM_TINT = {
  A: [1.0, 0.95, 0.9], B: [0.95, 0.95, 1.0], C: [0.82, 0.95, 1.1], D: [0.98, 0.85, 1.1],
  E: [1.05, 0.9, 0.88], F: [1.1, 0.82, 0.98], G: [1.1, 0.82, 0.82],
};

const LIGHT_SLOTS = 4;

export function buildDungeon(scene) {
  const T = textures();
  const rand = rng(7);
  const root = new THREE.Group();
  scene.add(root);
  scene.background = new THREE.Color(0x06050b);
  scene.fog = new THREE.FogExp2(0x06050b, 0.021);

  const obstacles = PILLARS.map((p) => ({ ...p })); // circles the player/enemies can't enter
  const torches = []; // { x, y, z, flame, sprite, phase }
  const pillarMeshes = [];
  const animated = { runes: [], crystals: [], banners: [] };
  const tmp = new THREE.Object3D();
  const col = new THREE.Color();

  // ----- Lights -----
  const hemi = new THREE.HemisphereLight(0x7480d0, 0x1a1030, 0.75);
  const sun = new THREE.DirectionalLight(0xaab8ff, 1.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -17; sc.right = 17; sc.top = 17; sc.bottom = -17; sc.near = 1; sc.far = 70;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);

  // A soft light that follows the hero so they are always readable, plus torch lights that
  // get handed to whichever torches are nearest.
  const playerLight = new THREE.PointLight(0xbfd8ff, 22, 11, 2);
  scene.add(playerLight);
  const torchLights = [];
  for (let i = 0; i < LIGHT_SLOTS; i++) {
    const l = new THREE.PointLight(0xff9040, 55, 15, 2);
    scene.add(l);
    torchLights.push(l);
  }

  // ----- Ground -----
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: 0x030207 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W * CELL / 2, -0.05, H * CELL / 2);
  root.add(ground);

  // ----- Floor -----
  const floorGeo = new THREE.PlaneGeometry(CELL, CELL);
  floorGeo.rotateX(-Math.PI / 2);
  const cells = [];
  for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) if (isFloor(cx, cy)) cells.push([cx, cy]);
  const cracked = cells.filter(() => rand() < 0.22);
  const crackedSet = new Set(cracked.map(([x, y]) => y * W + x));
  const plain = cells.filter(([x, y]) => !crackedSet.has(y * W + x));
  const makeFloor = (list, tex) => {
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.05, color: 0xc8cce0 });
    const mesh = new THREE.InstancedMesh(floorGeo, mat, list.length);
    list.forEach(([cx, cy], i) => {
      tmp.position.set(cx * CELL + CELL / 2, 0, cy * CELL + CELL / 2);
      tmp.rotation.set(0, 0, 0);
      tmp.scale.set(1, 1, 1);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      const room = roomAt(cx * CELL + 1, cy * CELL + 1);
      const tint = (room && ROOM_TINT[room.id]) || [1, 1, 1];
      const v = 0.72 + rand() * 0.3;
      col.setRGB(tint[0] * v, tint[1] * v, tint[2] * v);
      mesh.setColorAt(i, col);
    });
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
  };
  makeFloor(plain, T.slabA);
  makeFloor(cracked, T.slabB);

  // ----- Walls -----
  // Walls south of a floor cell (between the floor and the camera) are kept low so they never
  // hide the action. All other walls are tall.
  const lowWalls = [], tallWalls = [];
  for (let cy = 0; cy < H; cy++) {
    for (let cx = 0; cx < W; cx++) {
      if (isFloor(cx, cy)) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (isFloor(cx + dx, cy + dy)) { near = true; break; }
      if (!near) continue;
      (isFloor(cx, cy - 1) ? lowWalls : tallWalls).push([cx, cy]);
    }
  }
  const topMat = new THREE.MeshStandardMaterial({ color: 0x1b1a25, roughness: 1 });
  const makeWalls = (list, h, tex) => {
    const geo = new THREE.BoxGeometry(CELL, h, CELL);
    const side = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0.02, color: 0xc2c6dc });
    const mesh = new THREE.InstancedMesh(geo, [side, side, topMat, topMat, side, side], list.length);
    list.forEach(([cx, cy], i) => {
      tmp.position.set(cx * CELL + CELL / 2, h / 2, cy * CELL + CELL / 2);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      const v = 0.7 + rand() * 0.35;
      col.setRGB(v, v, v * 1.04);
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
  };
  makeWalls(lowWalls, 1.2, T.brickLow);
  makeWalls(tallWalls, 4.4, T.brickTall);

  // ----- Shared pieces -----
  const glowSprite = (color, size, opacity = 0.9) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    s.scale.set(size, size, 1);
    return s;
  };
  const stone = new THREE.MeshStandardMaterial({ color: 0x3b3a4a, roughness: 0.9, metalness: 0.05 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x24232e, roughness: 0.85, metalness: 0.1 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a33, roughness: 0.5, metalness: 0.8 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa23c });
  const box = (w, h, d, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  // ----- Pillars -----
  const pillarGeo = new THREE.CylinderGeometry(0.5, 0.58, 4.2, 10);
  for (const p of PILLARS) {
    const mat = new THREE.MeshStandardMaterial({
      map: T.brickPillar, color: 0xb4b8d0, roughness: 0.9, transparent: true, opacity: 1,
    });
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(pillarGeo, mat);
    shaft.position.y = 2.1;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 1.4), mat);
    base.position.y = 0.18;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.4, 1.3), mat);
    cap.position.y = 4.15;
    for (const m of [shaft, base, cap]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
    g.position.set(p.x, 0, p.z);
    root.add(g);
    pillarMeshes.push({ x: p.x, z: p.z, mat, target: 1 });
  }

  // ----- Torches (on tall back walls) -----
  const torchCells = tallWalls.filter(([cx, cy]) => isFloor(cx, cy + 1) && cx % 5 === 2);
  for (const [cx, cy] of torchCells) {
    const x = cx * CELL + CELL / 2, z = (cy + 1) * CELL;
    box(0.12, 0.34, 0.12, iron, x, 2.0, z - 0.08, false);
    box(0.28, 0.06, 0.2, iron, x, 1.85, z - 0.1, false);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 6), flameMat);
    flame.position.set(x, 2.4, z - 0.1);
    root.add(flame);
    const sprite = glowSprite(0xff8a30, 2.4);
    sprite.position.set(x, 2.4, z - 0.25);
    root.add(sprite);
    torches.push({ x, y: 2.3, z: z - 0.6, flame, sprite, phase: rand() * 10 });
  }

  // Free-standing braziers in the throne room and ritual chamber
  const brazier = (x, z) => {
    box(0.9, 0.18, 0.9, darkStone, x, 0.09, z);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.3, 0.55, 8), iron);
    bowl.position.set(x, 1.0, z);
    bowl.castShadow = true;
    root.add(bowl);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.8, 6), iron);
    stem.position.set(x, 0.5, z);
    root.add(stem);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 7), flameMat);
    flame.position.set(x, 1.65, z);
    root.add(flame);
    const sprite = glowSprite(0xff7a2a, 3.6);
    sprite.position.set(x, 1.7, z);
    root.add(sprite);
    torches.push({ x, y: 1.9, z, flame, sprite, phase: rand() * 10 });
    obstacles.push({ x, z, r: 0.55 });
  };
  for (const [id, fx, fy] of [['G', 0.3, 0.22], ['G', 0.7, 0.22], ['F', 0.5, 0.08], ['A', 0.35, 0.92], ['A', 0.65, 0.92]]) {
    const p = inRoom(id, fx, fy);
    brazier(p.x, p.z);
  }

  // ----- Banners (hang on the north wall of each room) -----
  const banners = [
    ['A', [0.32, 0.68], 'bannerRed'], ['B', [0.5], 'bannerRed'],
    ['E', [0.18, 0.5, 0.82], 'bannerRed'], ['F', [0.22, 0.78], 'bannerPurple'],
    ['G', [0.25, 0.4, 0.6, 0.75], 'bannerPurple'], ['C', [0.5], 'bannerPurple'], ['D', [0.5], 'bannerRed'],
  ];
  for (const [id, xs, texName] of banners) {
    const room = ROOMS.find((r) => r.id === id);
    for (const fx of xs) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1.3, 2.6),
        new THREE.MeshStandardMaterial({ map: T[texName], roughness: 1, side: THREE.DoubleSide, transparent: true, alphaTest: 0.4 }),
      );
      m.position.set((room.x + room.w * fx) * CELL, 2.7, room.y * CELL + 0.12);
      root.add(m);
      animated.banners.push({ m, phase: rand() * 6 });
    }
  }

  // ----- Crystals -----
  const crystalCluster = (x, z, color, scale = 1) => {
    const mat = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 1.6, roughness: 0.25, metalness: 0.2, flatShading: true,
    });
    for (let i = 0; i < 4; i++) {
      const h = (0.9 + rand() * 1.1) * scale;
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat);
      c.scale.set(0.22 * scale, h, 0.22 * scale);
      c.position.set(x + (rand() - 0.5) * 0.7 * scale, h * 0.9, z + (rand() - 0.5) * 0.7 * scale);
      c.rotation.set((rand() - 0.5) * 0.5, rand() * 3, (rand() - 0.5) * 0.5);
      root.add(c);
    }
    const s = glowSprite(color, 3.2 * scale, 0.8);
    s.position.set(x, 0.9 * scale, z);
    root.add(s);
    animated.crystals.push({ s, phase: rand() * 6, base: 0.8 });
    obstacles.push({ x, z, r: 0.55 * scale });
  };
  for (const room of ROOMS) {
    if (!room.crystal) continue;
    for (const [fx, fy] of [[0.1, 0.12], [0.9, 0.12], [0.1, 0.9], [0.9, 0.9]]) {
      const p = inRoom(room.id, fx, fy);
      crystalCluster(p.x, p.z, room.crystal);
    }
  }

  // ----- Magic circles on the floor -----
  const runeDecal = (id, fx, fy, size, tex, speed) => {
    const p = inRoom(id, fx, fy);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8, fog: true }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, 0.03, p.z);
    root.add(m);
    animated.runes.push({ m, speed, phase: rand() * 6 });
    return p;
  };
  runeDecal('A', 0.5, 0.72, 5.5, T.rune.cyan, 0.15); // the safe spawn circle
  runeDecal('F', 0.5, 0.5, 11, T.rune.pink, -0.1);
  runeDecal('G', 0.5, 0.62, 12, T.rune.red, 0.08);
  runeDecal('B', 0.5, 0.5, 7, T.rune.cyan, 0.06);

  // ----- Throne (north end of the Throne of Ruin) -----
  {
    const tp = inRoom('G', 0.5, 0);
    const z0 = tp.z + 0.2;
    box(8, 0.36, 4.6, darkStone, tp.x, 0.18, z0 + 2.3);
    box(6, 0.36, 3.6, stone, tp.x, 0.54, z0 + 1.9);
    box(2.0, 3.6, 0.6, darkStone, tp.x, 2.2, z0 + 0.5);
    box(1.5, 0.7, 1.3, stone, tp.x, 1.05, z0 + 1.35);
    box(0.34, 1.2, 1.3, darkStone, tp.x - 0.95, 1.2, z0 + 1.35);
    box(0.34, 1.2, 1.3, darkStone, tp.x + 0.95, 1.2, z0 + 1.35);
    for (const dx of [-0.8, 0, 0.8]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.0 + (dx === 0 ? 0.5 : 0), 5), darkStone);
      spike.position.set(tp.x + dx, 4.5 + (dx === 0 ? 0.25 : 0), z0 + 0.5);
      spike.castShadow = true;
      root.add(spike);
    }
    obstacles.push({ x: tp.x, z: z0 + 1.2, r: 1.7 });
    crystalCluster(tp.x - 3.2, z0 + 1.6, 0xff4a6a, 1.5);
    crystalCluster(tp.x + 3.2, z0 + 1.6, 0xff4a6a, 1.5);
  }

  // ----- Shrine (heals; sits in the Entrance Hall) -----
  const shrine = { x: SHRINE.x, z: SHRINE.z, r: SHRINE.r, gem: null, glow: null };
  {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.4, 10), stone);
    base.position.set(shrine.x, 0.2, shrine.z);
    base.receiveShadow = true;
    root.add(base);
    box(0.5, 1.1, 0.5, darkStone, shrine.x, 0.95, shrine.z);
    box(0.8, 0.14, 0.8, stone, shrine.x, 1.55, shrine.z);
    const mat = new THREE.MeshStandardMaterial({ color: 0x7fe9ff, emissive: 0x7fe9ff, emissiveIntensity: 2, roughness: 0.15, flatShading: true });
    shrine.gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mat);
    shrine.gem.position.set(shrine.x, 2.2, shrine.z);
    root.add(shrine.gem);
    shrine.glow = glowSprite(0x7fe9ff, 3.5, 0.9);
    shrine.glow.position.set(shrine.x, 2.2, shrine.z);
    root.add(shrine.glow);
    runeDecal('A', 0.18, 0.3, 3.2, T.rune.cyan, -0.3);
    obstacles.push({ x: shrine.x, z: shrine.z, r: shrine.r });
  }

  // ----- Bones scattered around -----
  {
    const count = 140;
    const mat = new THREE.MeshStandardMaterial({ color: 0xcfc6ad, roughness: 0.9 });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.07, 0.08), mat, count);
    let n = 0;
    while (n < count) {
      const room = ROOMS[Math.floor(rand() * ROOMS.length)];
      if (room.id === 'A' && rand() < 0.8) continue;
      const x = (room.x + 1 + rand() * (room.w - 2)) * CELL, z = (room.y + 1 + rand() * (room.h - 2)) * CELL;
      tmp.position.set(x, 0.05 + rand() * 0.04, z);
      tmp.rotation.set((rand() - 0.5) * 0.4, rand() * 6.28, (rand() - 0.5) * 0.4);
      tmp.scale.setScalar(0.7 + rand() * 0.9);
      tmp.updateMatrix();
      mesh.setMatrixAt(n++, tmp.matrix);
    }
    mesh.frustumCulled = false;
    root.add(mesh);
  }

  // ----- Dust motes drifting in the air -----
  const DUST = 160;
  const dustPos = new Float32Array(DUST * 3);
  const dustSeed = [];
  for (let i = 0; i < DUST; i++) dustSeed.push([rand(), rand(), rand(), rand()]);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    map: T.glow, size: 0.22, transparent: true, opacity: 0.5, depthWrite: false,
    blending: THREE.AdditiveBlending, color: 0xb8c4ff, sizeAttenuation: true,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // ---------- Per-frame update ----------
  let lightTimer = 0;
  const dungeon = {
    grid: GRID,
    rooms: ROOMS,
    obstacles,
    shrine,
    sun,
    playerLight,
    activeLights: LIGHT_SLOTS,
    dustCount: DUST,

    setQuality(q) {
      this.activeLights = Math.min(LIGHT_SLOTS, q.lights);
      this.dustCount = Math.min(DUST, q.particles);
      dustGeo.setDrawRange(0, this.dustCount);
    },

    setParticles(on) {
      dust.visible = on;
    },

    setShadows(on) {
      sun.castShadow = on;
    },

    // tSec: seconds since start. (px, pz) is the focus point (player or menu camera).
    update(tSec, dt, px, pz) {
      // torch flicker
      for (const t of torches) {
        const f = 0.85 + 0.15 * Math.sin(tSec * 9 + t.phase) + 0.08 * Math.sin(tSec * 23 + t.phase * 2);
        t.flame.scale.set(f, 0.8 + 0.4 * f, f);
        t.sprite.material.opacity = 0.65 + 0.3 * f;
      }
      // hand out the torch lights to the nearest torches (a few times a second)
      lightTimer -= dt;
      if (lightTimer <= 0) {
        lightTimer = 0.25;
        const sorted = torches
          .map((t) => ({ t, d: (t.x - px) ** 2 + (t.z - pz) ** 2 }))
          .sort((a, b) => a.d - b.d);
        torchLights.forEach((l, i) => {
          const pick = sorted[i];
          if (pick && i < this.activeLights && pick.d < 22 * 22) {
            l.position.set(pick.t.x, pick.t.y, pick.t.z);
            l.userData.on = true;
          } else {
            l.userData.on = false;
          }
        });
      }
      torchLights.forEach((l, i) => {
        const want = l.userData.on ? 55 * (0.88 + 0.12 * Math.sin(tSec * 11 + i * 2)) : 0;
        l.intensity += (want - l.intensity) * Math.min(1, dt * 6);
      });
      playerLight.position.set(px, 3.2, pz + 0.8);

      // pillars between the camera and the hero fade out
      for (const p of pillarMeshes) {
        const blocking = p.z > pz + 0.4 && p.z < pz + 9 && Math.abs(p.x - px) < 2.4;
        p.target = blocking ? 0.16 : 1;
        p.mat.opacity += (p.target - p.mat.opacity) * Math.min(1, dt * 8);
      }

      for (const r of animated.runes) {
        r.m.rotation.z += r.speed * dt;
        r.m.material.opacity = 0.62 + 0.2 * Math.sin(tSec * 1.6 + r.phase);
      }
      for (const c of animated.crystals) c.s.material.opacity = c.base * (0.8 + 0.2 * Math.sin(tSec * 2 + c.phase));
      for (const b of animated.banners) b.m.rotation.z = Math.sin(tSec * 0.9 + b.phase) * 0.03;
      shrine.gem.rotation.y += dt * 1.2;
      shrine.gem.position.y = 2.2 + Math.sin(tSec * 1.8) * 0.12;
      shrine.glow.material.opacity = 0.75 + 0.2 * Math.sin(tSec * 2.4);

      // dust
      for (let i = 0; i < DUST; i++) {
        const s = dustSeed[i];
        dustPos[i * 3] = px + (((s[0] * 40 + tSec * (0.25 + s[3] * 0.3)) % 40) - 20);
        dustPos[i * 3 + 1] = 0.4 + ((s[1] * 6 + tSec * 0.12 * (0.5 + s[3])) % 6);
        dustPos[i * 3 + 2] = pz + (((s[2] * 40 + tSec * 0.18) % 40) - 20);
      }
      dustGeo.attributes.position.needsUpdate = true;

      // moon-light shadow follows the focus
      sun.position.set(px + 10, 18, pz + 8);
      sun.target.position.set(px, 0, pz);
    },

    // Walls/pillars the camera could be behind: used by nothing yet, kept for future fog-of-war
    roomAt,
  };
  return dungeon;
}
