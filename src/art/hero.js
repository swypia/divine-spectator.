import * as THREE from 'three';

// Helpers that turn the plain grey mannequin (public/models/hero.glb) into a styled character:
//   recolorMesh   paints clothes/skin/boots by body region (vertex colors, no texture files)
//   buildParts    attaches hair, face, scarf, coat tails, etc. to the right bones
//   buildSword    a sword with a scabbard, shown on the back or in the hand
//   addOutline    a dark "ink" outline around the body (manhwa look)

const _c = new THREE.Color();

// ---------- Body colors ----------

function regionOf(boneName, y) {
  const n = boneName.toLowerCase();
  if (n === 'head' || n.startsWith('neck')) return 'skin';
  if (/^(hand|thumb|index|middle|ring|pinky)/.test(n)) return 'glove';
  if (n.startsWith('lowerarm')) return 'bracer';
  if (n.startsWith('upperarm') || n.startsWith('clavicle') || n.startsWith('spine')) return 'coat';
  if (n.startsWith('pelvis')) return y > 1.0 ? 'coat' : y > 0.935 ? 'belt' : 'pants';
  if (n.startsWith('thigh')) return 'pants';
  if (n.startsWith('calf')) return y < 0.4 ? 'boot' : 'pants';
  if (n.startsWith('foot') || n.startsWith('ball')) return 'boot';
  return 'coat';
}

// Paints one skinned mesh using `palette` ({skin, coat, pants, boot, glove, belt, bracer} as hex numbers)
export function recolorMesh(mesh, palette) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  if (!pos || !si || !sw || !mesh.skeleton) return false;
  const bones = mesh.skeleton.bones;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (w > bw) { bw = w; best = si.getComponent(i, k); }
    }
    const bone = bones[best];
    const region = regionOf(bone ? bone.name : '', pos.getY(i));
    _c.setHex(palette[region] ?? palette.coat);
    // a little shading variation so flat colors don't look plastic
    const r = Math.sin(i * 12.9898) * 43758.5453;
    const v = 0.94 + 0.12 * (r - Math.floor(r));
    colors[i * 3] = _c.r * v;
    colors[i * 3 + 1] = _c.g * v;
    colors[i * 3 + 2] = _c.b * v;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return true;
}

// ---------- Attached parts ----------

const UNIT_SPHERE = new THREE.SphereGeometry(1, 12, 9);
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

function geometryFor(p) {
  switch (p.kind) {
    case 'sphere': return { geo: UNIT_SPHERE, scale: p.args.length === 3 ? p.args : [p.args[0], p.args[0], p.args[0]] };
    case 'box': return { geo: UNIT_BOX, scale: p.args };
    case 'cone': return { geo: new THREE.ConeGeometry(p.args[0], p.args[1], p.args[2] || 6), scale: [1, 1, 1] };
    case 'cyl': return { geo: new THREE.CylinderGeometry(p.args[0], p.args[1], p.args[2], p.args[3] || 8), scale: [1, 1, 1] };
    case 'torus': return { geo: new THREE.TorusGeometry(p.args[0], p.args[1], 8, 16), scale: [1, 1, 1] };
    default: return { geo: UNIT_BOX, scale: [0.05, 0.05, 0.05] };
  }
}

export function makeMaterial(color, { glow = 0, metal = 0, rough = 0.8 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: metal,
    emissive: glow > 0 ? color : 0x000000, emissiveIntensity: glow,
  });
  m.userData.baseEmissive = glow > 0 ? color : 0x000000;
  m.userData.baseIntensity = glow;
  return m;
}

// Builds every part in `parts`, parents each to its bone (keeping its model-space pose),
// and returns the list of materials created (so hit-flashes can tint them too).
// `model` must already be in the scene with its final scale and position.
export function buildParts(model, parts, bonesByName) {
  const mats = new Map();
  const made = [];
  model.updateMatrixWorld(true);
  for (const p of parts) {
    const bone = bonesByName[p.bone.toLowerCase()];
    if (!bone) continue;
    const key = `${p.color}|${p.glow}|${p.metal}|${p.rough}`;
    let mat = mats.get(key);
    if (!mat) {
      mat = makeMaterial(p.color, p);
      mats.set(key, mat);
    }
    const { geo, scale } = geometryFor(p);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    mesh.castShadow = true;
    model.add(mesh);
    mesh.updateMatrixWorld(true);
    bone.attach(mesh);
    made.push(mesh);
  }
  return { meshes: made, materials: [...mats.values()] };
}

// ---------- Sword ----------
// Local frame: origin at the grip centre, blade along +Y, cross-guard width along X.
export function buildSword({ rusty = false } = {}) {
  const group = new THREE.Group();
  const steel = makeMaterial(rusty ? 0x7a5a45 : 0xd7e6f5, { metal: 0.85, rough: rusty ? 0.7 : 0.25 });
  const gold = makeMaterial(rusty ? 0x5c4a3a : 0xd9b04a, { metal: 0.8, rough: 0.35 });
  const leather = makeMaterial(0x2a1c14, { rough: 0.9 });
  const glow = makeMaterial(rusty ? 0xff3b2e : 0x5fd8ff, { glow: 1.4 });
  const sheathMat = makeMaterial(0x1b1620, { rough: 0.6, metal: 0.2 });

  const add = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // Always visible: hilt
  add(group, new THREE.SphereGeometry(0.03, 8, 6), gold, 0, -0.115, 0);
  add(group, new THREE.BoxGeometry(0.042, 0.19, 0.042), leather, 0, 0, 0);
  add(group, new THREE.BoxGeometry(0.23, 0.03, 0.05), gold, 0, 0.108, 0);
  add(group, new THREE.SphereGeometry(0.022, 8, 6), gold, -0.115, 0.108, 0);
  add(group, new THREE.SphereGeometry(0.022, 8, 6), gold, 0.115, 0.108, 0);

  // Drawn only: the blade
  const blade = new THREE.Group();
  add(blade, new THREE.BoxGeometry(0.072, 0.8, 0.014), steel, 0, 0.523, 0);
  const tip = add(blade, new THREE.ConeGeometry(0.0509, 0.1, 4), steel, 0, 0.973, 0);
  tip.rotation.y = Math.PI / 4;
  tip.scale.z = 0.2;
  add(blade, new THREE.BoxGeometry(0.014, 0.62, 0.018), glow, 0, 0.5, 0);
  group.add(blade);

  // Sheathed only: the scabbard (hides the blade)
  const scabbard = new THREE.Group();
  add(scabbard, new THREE.BoxGeometry(0.06, 0.9, 0.042), sheathMat, 0, 0.57, 0);
  add(scabbard, new THREE.BoxGeometry(0.075, 0.06, 0.055), gold, 0, 0.16, 0);
  add(scabbard, new THREE.BoxGeometry(0.07, 0.05, 0.05), gold, 0, 1.0, 0);
  group.add(scabbard);

  const materials = [steel, gold, leather, glow, sheathMat];
  const setDrawn = (drawn) => {
    blade.visible = drawn;
    scabbard.visible = !drawn;
  };
  setDrawn(false);
  return { group, blade, scabbard, setDrawn, materials };
}

// Where the sword sits. Numbers found by rendering the animations and checking by eye.
export const SWORD_HAND = { pos: [-0.02, 0.08, 0], rotX: Math.PI / 2 }; // in hand_r local space
export const SWORD_BACK = { pos: [-0.12, 1.585, -0.225], rotZ: Math.PI + 0.347 }; // model space, parented to spine_03

// ---------- Outline ----------
// A slightly fatter, black, back-faced copy of the skinned mesh gives a clean ink outline.
export function addOutline(mesh, color = 0x05030a, thickness = 0.02) {
  try {
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
         transformed += normalize(objectNormal) * ${thickness.toFixed(4)};`,
      );
    };
    mat.customProgramCacheKey = () => `outline${thickness}`;
    const hull = new THREE.SkinnedMesh(mesh.geometry, mat);
    hull.bind(mesh.skeleton, mesh.bindMatrix);
    hull.position.copy(mesh.position);
    hull.quaternion.copy(mesh.quaternion);
    hull.scale.copy(mesh.scale);
    hull.frustumCulled = false;
    hull.castShadow = false;
    hull.receiveShadow = false;
    mesh.parent.add(hull);
    return hull;
  } catch (e) {
    console.warn('Outline skipped', e);
    return null;
  }
}
