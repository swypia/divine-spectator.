import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { PLAYER_BASE } from '../core/config.js';
import { ProceduralHero, ProceduralCrawler } from './procedural.js';
import { HERO_PARTS, HOLLOW_PARTS, PALETTES } from './heroSpec.js';
import {
  recolorMesh, buildParts, buildSword, addOutline, SWORD_HAND, SWORD_BACK,
} from './hero.js';

// Loads real 3D models from public/models/ (hero.glb, monster.glb) and wraps them in an
// "actor" with a simple interface the game uses:
//   actor.root                  the object to position and rotate (faces +Z)
//   actor.setState(name, opts)  idle swordIdle walk run slash punch punch2 cast hit death windup recover
//   actor.update(dt)
//   actor.setTint(hex | null, strength)
//   actor.setSwordDrawn(bool)   (hero only)
// If a model file is missing, a built-in stand-in is used instead.

// Model packs name animations differently. For each game state we try these name patterns in order.
const PATTERNS = {
  idle: [/^idle_loop/i, /^idle/i, /idle/i, /stand/i],
  swordIdle: [/^sword_idle/i],
  walk: [/^walk_loop/i, /^walk/i, /walk/i, /^jog/i, /run/i],
  jog: [/^jog_fwd/i, /^jog/i, /jog/i, /^run/i, /^sprint/i, /^walk/i],
  run: [/^sprint_loop/i, /^sprint/i, /^run/i, /^jog_fwd/i, /^jog/i, /run|sprint|jog/i, /^walk/i, /walk/i],
  slash: [/^sword_attack/i, /^attack/i, /attack/i, /slash/i, /swing/i, /bite/i, /melee/i, /sword/i, /combo/i],
  punch: [/^punch_jab/i, /punch/i],
  punch2: [/^punch_cross/i, /punch/i],
  cast: [/^spell_simple_shoot/i, /spell/i, /cast/i],
  hit: [/^hit_chest/i, /hit/i, /hurt/i, /damage/i, /react/i],
  death: [/^death01/i, /^death/i, /death/i, /die/i, /dead/i],
};
const ONE_SHOT = new Set(['slash', 'punch', 'punch2', 'cast', 'hit', 'death']);
// If a state has no animation, fall back to the next one in its list.
const FALLBACK = {
  idle: ['idle'],
  swordIdle: ['swordIdle', 'idle'],
  walk: ['walk', 'run', 'idle'],
  jog: ['jog', 'run', 'walk', 'idle'],
  run: ['run', 'walk', 'idle'],
  slash: ['slash', 'punch'],
  attack: ['slash', 'punch'],
  punch: ['punch', 'slash'],
  punch2: ['punch2', 'punch', 'slash'],
  cast: ['cast', 'slash', 'punch'],
  hit: ['hit'],
  death: ['death'],
  windup: ['slash', 'idle'],
  recover: ['idle'],
};

function pickClip(clips, patterns) {
  for (const p of patterns) {
    const c = clips.find((clip) => p.test(clip.name));
    if (c) return c;
  }
  return null;
}

export const models = {}; // name -> loaded glTF
export const modelInfo = {}; // name -> { ok, clips, matched }
const loader = new GLTFLoader();

async function tryLoad(name) {
  for (const ext of ['.glb', '.gltf']) {
    try {
      const url = `${import.meta.env.BASE_URL}models/${name}${ext}`;
      return await loader.loadAsync(url);
    } catch {
      /* not there: try the next one */
    }
  }
  return null;
}

export async function loadModels(names = ['hero', 'monster']) {
  for (const name of names) {
    const gltf = await tryLoad(name);
    if (!gltf) {
      modelInfo[name] = { ok: false, clips: [], matched: [] };
      continue;
    }
    models[name] = gltf;
    const clips = gltf.animations || [];
    const matched = Object.keys(PATTERNS).filter((k) => pickClip(clips, PATTERNS[k]));
    modelInfo[name] = { ok: true, clips: clips.map((c) => c.name), matched };
    console.log(`[model ${name}] animations found:`, modelInfo[name].clips);
  }
  return modelInfo;
}

// Shared animation logic for any model with a skeleton
class BaseActor {
  constructor() {
    this.root = new THREE.Group();
    this.mats = [];
    this.state = 'idle';
    this.active = null;
    this.hold = null;
    this.actions = {};
  }

  setupAnimations(model, clips) {
    this.mixer = new THREE.AnimationMixer(model);
    for (const key of Object.keys(PATTERNS)) {
      const clip = pickClip(clips, PATTERNS[key]);
      if (clip) this.actions[key] = this.mixer.clipAction(clip);
    }
  }

  // opts: restart, duration (seconds for the WHOLE clip), timeScale, startAt (0-1), holdAt (0-1)
  setState(state, opts = {}) {
    const chain = FALLBACK[state] || ['idle'];
    const key = chain.find((k) => this.actions[k]);
    this.state = state;
    if (!key) return;
    const action = this.actions[key];
    const loops = !ONE_SHOT.has(key);
    if (this.active === action && !opts.restart) {
      if (loops && opts.timeScale) action.timeScale = opts.timeScale;
      return;
    }
    const prev = this.active;
    const clip = action.getClip();
    action.reset();
    action.setLoop(loops ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = !loops;
    action.timeScale = opts.duration ? clip.duration / opts.duration : opts.timeScale || 1;
    if (opts.startAt) action.time = clip.duration * opts.startAt;
    this.hold = opts.holdAt ? clip.duration * opts.holdAt : null;
    action.enabled = true;
    if (prev && prev !== action) action.crossFadeFrom(prev, 0.12, false);
    action.play();
    this.active = action;
  }

  update(dt) {
    if (!this.mixer) return;
    this.mixer.update(dt);
    if (this.hold !== null && this.active && this.active.time > this.hold) this.active.time = this.hold;
  }

  setTint(color, strength = 0.6) {
    for (const m of this.mats) {
      if (!m.emissive) continue;
      if (color === null) {
        m.emissive.setHex(m.userData.baseEmissive || 0);
        m.emissiveIntensity = m.userData.baseIntensity || 0;
      } else {
        m.emissive.setHex(color);
        m.emissiveIntensity = strength;
      }
    }
  }

  setSwordDrawn() {}

  // Scales the model to `height` and stands it on the ground
  fit(model, height) {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    model.scale.multiplyScalar(size.y > 0 ? height / size.y : 1);
    model.updateMatrixWorld(true);
    box.setFromObject(model);
    model.position.y -= box.min.y;
    model.updateMatrixWorld(true);
  }
}

// A plain glTF model (for example a monster.glb you add yourself)
class GltfActor extends BaseActor {
  constructor(src, height) {
    super();
    this.height = height;
    this.model = SkeletonUtils.clone(src.scene);
    this.fit(this.model, height);
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      const cloned = list.map((m) => {
        const c = m.clone();
        if (c.emissive) {
          c.userData.baseEmissive = c.emissive.getHex();
          c.userData.baseIntensity = c.emissiveIntensity;
          this.mats.push(c);
        }
        return c;
      });
      o.material = Array.isArray(o.material) ? cloned : cloned[0];
    });
    this.root.add(this.model);
    this.setupAnimations(this.model, src.animations || []);
    this.setState('idle');
  }
}

// The styled mannequin: painted body, attached hair/clothes parts, outline, and a sword.
class RiggedActor extends BaseActor {
  // opts: { parts, palette, outline, sword: 'back' | 'hand' | null, rusty }
  constructor(src, height, opts) {
    super();
    this.height = height;
    this.model = SkeletonUtils.clone(src.scene);
    this.fit(this.model, height);

    const bones = {};
    const meshes = [];
    this.model.traverse((o) => {
      if (o.isBone) bones[o.name.toLowerCase()] = o;
      if (o.isMesh) meshes.push(o);
    });

    for (const mesh of meshes) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      const painted = recolorMesh(mesh, opts.palette);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: painted, roughness: 0.78, metalness: 0.06,
      });
      mat.userData.baseEmissive = 0x000000;
      mat.userData.baseIntensity = 0;
      mesh.material = mat;
      this.mats.push(mat);
      if (opts.outline !== false && mesh.isSkinnedMesh) addOutline(mesh, opts.outlineColor || 0x05030a, 0.02);
    }
    this.root.add(this.model);
    this.root.updateMatrixWorld(true);

    // Hair, face, scarf, armor pieces...
    try {
      const built = buildParts(this.model, opts.parts, bones);
      this.mats.push(...built.materials);
    } catch (e) {
      console.warn('Character parts skipped', e);
    }

    // Sword
    this.bones = bones;
    this.sword = null;
    if (opts.sword) {
      try {
        const kit = buildSword({ rusty: !!opts.rusty });
        this.sword = kit;
        this.mats.push(...kit.materials);
        const s = kit.group;
        // Work out the back pose (model space -> spine bone local) once
        s.position.set(...SWORD_BACK.pos);
        s.rotation.set(0, 0, SWORD_BACK.rotZ);
        this.model.add(s);
        this.model.updateMatrixWorld(true);
        const spine = bones.spine_03 || bones.spine_02 || bones.spine_01;
        spine.attach(s);
        this.backLocal = { pos: s.position.clone(), quat: s.quaternion.clone(), scale: s.scale.clone() };
        this.setSwordDrawn(opts.sword === 'hand');
      } catch (e) {
        console.warn('Sword skipped', e);
        this.sword = null;
      }
    }

    this.setupAnimations(this.model, src.animations || []);
    this.setState('idle');
  }

  setSwordDrawn(drawn) {
    if (!this.sword) return;
    const s = this.sword.group;
    if (drawn) {
      const hand = this.bones.hand_r;
      if (!hand) return;
      hand.add(s);
      s.position.set(...SWORD_HAND.pos);
      s.quaternion.setFromEuler(new THREE.Euler(SWORD_HAND.rotX, 0, 0));
      s.scale.set(1, 1, 1);
    } else {
      const spine = this.bones.spine_03 || this.bones.spine_02 || this.bones.spine_01;
      spine.add(s);
      s.position.copy(this.backLocal.pos);
      s.quaternion.copy(this.backLocal.quat);
      s.scale.copy(this.backLocal.scale);
    }
    this.sword.setDrawn(drawn);
    this.drawn = drawn;
  }
}

export function createHeroActor() {
  if (!models.hero) return new ProceduralHero();
  return new RiggedActor(models.hero, PLAYER_BASE.height, {
    parts: HERO_PARTS, palette: PALETTES.hero, sword: 'back',
  });
}

export function createEnemyActor(def) {
  if (def.kind === 'humanoid') {
    if (!models.hero) return new ProceduralCrawler();
    return new RiggedActor(models.hero, def.height, {
      parts: HOLLOW_PARTS, palette: PALETTES.hollow, sword: 'hand', rusty: true,
      outlineColor: 0x1a0505,
    });
  }
  const src = models[def.model];
  return src ? new GltfActor(src, def.height) : new ProceduralCrawler();
}
