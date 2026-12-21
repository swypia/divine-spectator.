import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { PLAYER_BASE } from '../core/config.js';
import { ProceduralHero, ProceduralCrawler } from './procedural.js';

// Loads real 3D models from public/models/ (hero.glb, monster.glb) and wraps them
// in an "actor" with a simple interface the game uses:
//   actor.root                  the object to position and rotate (faces +Z)
//   actor.setState(name, opts)  'idle' 'walk' 'run' 'attack' 'hit' 'death' 'windup' 'recover'
//   actor.update(dt)
//   actor.setTint(hex | null, strength)
// If a model file is missing, a built-in stand-in is used instead.

// Different model packs name their animations differently ("Idle_Loop", "Walk",
// "Armature|Run"...). For each game state we try these name patterns in order.
const PATTERNS = {
  idle: [/^idle_loop/i, /^idle/i, /idle/i, /stand/i],
  walk: [/^walk_loop/i, /^walk/i, /walk/i, /^jog/i, /run/i],
  run: [/^sprint_loop/i, /^sprint/i, /^run/i, /^jog/i, /run|sprint|jog/i, /^walk/i, /walk/i],
  attack: [/^sword_attack/i, /^attack/i, /attack/i, /slash/i, /swing/i, /punch/i, /bite/i, /melee/i, /sword/i, /combo/i],
  hit: [/^hit_chest/i, /hit/i, /hurt/i, /damage/i, /react/i],
  death: [/^death/i, /death/i, /die/i, /dead/i],
};
const ONE_SHOT = new Set(['attack', 'hit', 'death']);
// If a state has no animation, fall back to the next one in its list.
const FALLBACK = {
  idle: ['idle'], walk: ['walk', 'run', 'idle'], run: ['run', 'walk', 'idle'],
  attack: ['attack'], hit: ['hit'], death: ['death'],
  windup: ['idle'], recover: ['idle'],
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

class GltfActor {
  constructor(src, height) {
    this.root = new THREE.Group();
    this.height = height;
    this.model = SkeletonUtils.clone(src.scene);

    // Scale to the wanted height and stand the feet on the ground
    this.model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.model);
    const size = box.getSize(new THREE.Vector3());
    this.model.scale.multiplyScalar(size.y > 0 ? height / size.y : 1);
    this.model.updateMatrixWorld(true);
    box.setFromObject(this.model);
    this.model.position.y -= box.min.y;

    // Give each actor its own materials so tints (hit flash, warnings) don't leak
    this.mats = [];
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false; // animated models can be culled wrongly otherwise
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

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    const clips = src.animations || [];
    for (const key of Object.keys(PATTERNS)) {
      const clip = pickClip(clips, PATTERNS[key]);
      if (clip) this.actions[key] = this.mixer.clipAction(clip);
    }
    this.state = 'idle';
    this.active = null;
    this.setState('idle');
  }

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
    action.reset();
    action.setLoop(loops ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = !loops;
    action.timeScale = opts.duration
      ? action.getClip().duration / opts.duration
      : opts.timeScale || 1;
    action.enabled = true;
    if (prev && prev !== action) action.crossFadeFrom(prev, 0.12, false);
    action.play();
    this.active = action;
  }

  update(dt) {
    this.mixer.update(dt);
  }

  setTint(color, strength = 0.6) {
    for (const m of this.mats) {
      if (color === null) {
        m.emissive.setHex(m.userData.baseEmissive);
        m.emissiveIntensity = m.userData.baseIntensity;
      } else {
        m.emissive.setHex(color);
        m.emissiveIntensity = strength;
      }
    }
  }
}

export function createHeroActor() {
  return models.hero ? new GltfActor(models.hero, PLAYER_BASE.height) : new ProceduralHero();
}

export function createEnemyActor(def) {
  const src = models[def.model];
  return src ? new GltfActor(src, def.height) : new ProceduralCrawler();
}
