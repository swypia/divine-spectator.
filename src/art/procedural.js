import * as THREE from 'three';

// Built-in 3D stand-ins for the hero and the Rift Crawler, made from simple
// shapes. They are used ONLY when no real model file is found in public/models/.
// They share the same interface as real models (see actors.js), so the game
// treats both identically. Both face +Z, with their feet at y = 0.

const L = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function pivot(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  return g;
}

const ALIAS = { jog: 'run', slash: 'attack', punch: 'attack', punch2: 'attack', cast: 'attack', swordIdle: 'idle' };

class Base {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group(); // posed as a whole (e.g. falling over when dead)
    this.root.add(this.body);
    this.mats = [];
    this.state = 'idle';
    this.stateTime = 0;
    this.time = 0;
    this.duration = 0;
    this.height = 1.8;
  }

  m(color, emissive = 0x000000, intensity = 0) {
    const mat = new THREE.MeshStandardMaterial({
      color, flatShading: true, roughness: 0.75, metalness: 0.05,
      emissive, emissiveIntensity: intensity,
    });
    mat.userData.baseEmissive = emissive;
    mat.userData.baseIntensity = intensity;
    this.mats.push(mat);
    return mat;
  }

  setState(state, opts = {}) {
    state = ALIAS[state] || state; // new animation names map onto the stand-in's poses
    if (state !== this.state || opts.restart) {
      this.state = state;
      this.stateTime = 0;
    }
    if (opts.duration) this.duration = opts.duration;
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

  setSwordDrawn() {}

  update(dt) {
    this.time += dt;
    this.stateTime += dt;
    this.pose();
  }
}

export class ProceduralHero extends Base {
  constructor() {
    super();
    this.height = 1.8;
    const jacket = this.m(0x2b3a8a), jeans = this.m(0x2c3257), shoe = this.m(0x12121c);
    const skin = this.m(0xf0c8a0), hair = this.m(0x1a1a2e), scarf = this.m(0xd9435a);
    const blade = this.m(0xbfe6ff, 0x4aa8ff, 0.9), gold = this.m(0xd9b04a), grip = this.m(0x6b4a1a);
    const eye = this.m(0x10101c);

    const legGeo = new THREE.BoxGeometry(0.2, 0.85, 0.22);
    const shoeGeo = new THREE.BoxGeometry(0.22, 0.12, 0.36);
    this.legL = pivot(-0.14, 0.92, 0);
    this.legL.add(mesh(legGeo, jeans, 0, -0.42, 0), mesh(shoeGeo, shoe, 0, -0.86, 0.05));
    this.legR = pivot(0.14, 0.92, 0);
    this.legR.add(mesh(legGeo, jeans, 0, -0.42, 0), mesh(shoeGeo, shoe, 0, -0.86, 0.05));

    this.upper = pivot(0, 0.92, 0);
    this.upper.add(mesh(new THREE.BoxGeometry(0.58, 0.68, 0.34), jacket, 0, 0.38, 0));
    this.upper.add(mesh(new THREE.BoxGeometry(0.5, 0.14, 0.42), scarf, 0, 0.76, 0));
    this.upper.add(mesh(new THREE.BoxGeometry(0.12, 0.42, 0.06), scarf, -0.12, 0.52, -0.22));

    const head = pivot(0, 1.0, 0);
    head.add(mesh(new THREE.SphereGeometry(0.21, 10, 8), skin));
    head.add(mesh(new THREE.SphereGeometry(0.235, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, 0, 0.02, -0.01));
    head.add(mesh(new THREE.BoxGeometry(0.4, 0.3, 0.12), hair, 0, -0.02, -0.16));
    head.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 0.03), eye, -0.08, 0.0, 0.2));
    head.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 0.03), eye, 0.08, 0.0, 0.2));
    this.upper.add(head);

    const armGeo = new THREE.BoxGeometry(0.15, 0.55, 0.15);
    const handGeo = new THREE.SphereGeometry(0.09, 8, 6);
    this.armL = pivot(-0.38, 0.7, 0);
    this.armL.add(mesh(armGeo, jacket, 0, -0.27, 0), mesh(handGeo, skin, 0, -0.58, 0));
    this.armR = pivot(0.38, 0.7, 0);
    this.armR.add(mesh(armGeo, jacket, 0, -0.27, 0), mesh(handGeo, skin, 0, -0.58, 0));
    const sword = pivot(0, -0.58, 0);
    sword.rotation.x = 1.9;
    sword.add(
      mesh(new THREE.BoxGeometry(0.07, 0.95, 0.025), blade, 0, 0.6, 0),
      mesh(new THREE.BoxGeometry(0.3, 0.06, 0.08), gold, 0, 0.1, 0),
      mesh(new THREE.BoxGeometry(0.05, 0.18, 0.05), grip, 0, 0, 0),
    );
    this.armR.add(sword);
    this.upper.add(this.armL, this.armR);

    this.body.add(this.legL, this.legR, this.upper);
  }

  pose() {
    const st = this.state;
    const moving = st === 'walk' || st === 'run';
    const ph = this.time * (st === 'run' ? 12 : 8);
    const s = moving ? Math.sin(ph) : 0;

    this.legL.rotation.x = s * 0.85;
    this.legR.rotation.x = -s * 0.85;
    this.upper.position.y = 0.92 + (moving ? Math.abs(Math.cos(ph)) * 0.05 : Math.sin(this.time * 2.4) * 0.012);
    this.upper.rotation.set(st === 'run' ? 0.2 : moving ? 0.07 : 0, 0, 0);
    this.armL.rotation.x = -s * 0.8;
    let armR = -0.3 + s * 0.4;
    let twist = 0;
    this.body.rotation.x = 0;
    this.body.position.y = 0;

    if (st === 'attack') {
      // raise the sword up and back, chop forward, return to ready
      const t = clamp(this.stateTime / (this.duration || 0.3), 0, 1);
      if (t < 0.3) {
        const k = easeOut(t / 0.3);
        armR = L(-0.3, -2.8, k);
        twist = L(0, 0.45, k);
      } else if (t < 0.7) {
        const k = easeOut((t - 0.3) / 0.4);
        armR = L(-2.8, -0.8, k);
        twist = L(0.45, -0.45, k);
      } else {
        const k = (t - 0.7) / 0.3;
        armR = L(-0.8, -0.3, k);
        twist = L(-0.45, 0, k);
      }
    } else if (st === 'hit') {
      this.upper.rotation.x = -0.4;
    } else if (st === 'death') {
      const t = clamp(this.stateTime / 0.7, 0, 1);
      this.body.rotation.x = -1.5 * easeOut(t);
      this.body.position.y = 0.25 * easeOut(t);
    }
    this.armR.rotation.x = armR;
    this.upper.rotation.y = twist;
  }
}

export class ProceduralCrawler extends Base {
  constructor() {
    super();
    this.height = 1.3;
    const hide = this.m(0x3b1d5a), plate = this.m(0x5a2f8a), spine = this.m(0x7c4bc4);
    const headM = this.m(0x4a2680), horn = this.m(0xe9dcff), claw = this.m(0xcdb6ff);
    const crack = this.m(0xd070ff, 0xd070ff, 0.9), eye = this.m(0xff4fd8, 0xff4fd8, 1.2);
    const legM = this.m(0x2a1745);

    this.bodyP = pivot(0, 0.5, 0);
    const torso = mesh(new THREE.SphereGeometry(0.55, 10, 8), hide);
    torso.scale.set(0.9, 0.62, 1.25);
    const back = mesh(new THREE.SphereGeometry(0.5, 10, 8), plate, 0, 0.12, -0.05);
    back.scale.set(0.8, 0.45, 1.05);
    this.bodyP.add(torso, back);
    for (let i = 0; i < 5; i++) {
      this.bodyP.add(mesh(new THREE.ConeGeometry(0.08, 0.3, 5), spine, 0, 0.42, -0.45 + i * 0.22));
    }
    this.bodyP.add(mesh(new THREE.BoxGeometry(0.05, 0.02, 0.7), crack, 0, 0.36, 0.05));
    this.bodyP.add(mesh(new THREE.BoxGeometry(0.3, 0.02, 0.05), crack, 0, 0.35, 0.1));

    this.head = pivot(0, 0.12, 0.72);
    const skull = mesh(new THREE.SphereGeometry(0.3, 10, 8), headM);
    skull.scale.set(1, 0.85, 1.1);
    this.head.add(skull, mesh(new THREE.BoxGeometry(0.3, 0.1, 0.34), hide, 0, -0.18, 0.12));
    const hornL = mesh(new THREE.ConeGeometry(0.07, 0.38, 5), horn, -0.16, 0.3, -0.05);
    hornL.rotation.z = 0.35;
    const hornR = mesh(new THREE.ConeGeometry(0.07, 0.38, 5), horn, 0.16, 0.3, -0.05);
    hornR.rotation.z = -0.35;
    this.head.add(hornL, hornR);
    this.head.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), eye, -0.14, 0.08, 0.26));
    this.head.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), eye, 0.14, 0.08, 0.26));
    this.bodyP.add(this.head);

    this.tail = pivot(0, 0.05, -0.7);
    const tailCone = mesh(new THREE.ConeGeometry(0.17, 0.9, 5), hide, 0, 0, -0.4);
    tailCone.rotation.x = -Math.PI / 2;
    this.tail.add(tailCone);
    this.bodyP.add(this.tail);

    // legs: front-left, front-right, back-left, back-right
    this.legs = [];
    const spots = [[-0.4, 0.4], [0.4, 0.4], [-0.4, -0.35], [0.4, -0.35]];
    for (const [x, z] of spots) {
      const leg = pivot(x, 0.42, z);
      leg.add(mesh(new THREE.BoxGeometry(0.11, 0.46, 0.11), legM, 0, -0.22, 0));
      const c = mesh(new THREE.ConeGeometry(0.06, 0.2, 5), claw, 0, -0.5, 0.03);
      c.rotation.x = Math.PI;
      leg.add(c);
      this.legs.push(leg);
    }
    this.body.add(this.bodyP, ...this.legs);
  }

  pose() {
    const st = this.state, T = this.time;
    let by = 0.5, brx = 0, sy = 1, sz = 1, hrx = 0, bx = 0;
    let trot = Math.sin(T * 3) * 0.25;
    let amp = 0, spd = 9;
    let fixed = null;
    this.body.rotation.z = 0;
    this.body.position.y = 0;

    switch (st) {
      case 'idle': by += Math.sin(T * 2.5) * 0.02; break;
      case 'walk': amp = 0.5; spd = 8; break;
      case 'run':
        amp = 0.9; spd = 17;
        by += Math.abs(Math.sin(T * 17)) * 0.05;
        trot = Math.sin(T * 9) * 0.4;
        break;
      case 'windup': // crouch and tremble: the telegraph
        by -= 0.12; sy = 0.85; bx = Math.sin(T * 55) * 0.03; hrx = 0.25;
        fixed = [0.5, 0.5, -0.4, -0.4];
        break;
      case 'attack': // stretched out, claws forward
        brx = 0.25; sz = 1.18; hrx = -0.15; trot = 0.5;
        fixed = [1.0, 1.0, -1.1, -1.1];
        break;
      case 'recover': // spent, vulnerable
        by -= 0.12; brx = -0.1; hrx = 0.35;
        fixed = [0.2, 0.2, 0, 0];
        break;
      case 'hit': // recoil
        brx = -0.35; hrx = -0.3;
        fixed = [0.4, 0.4, 0.2, 0.2];
        break;
      case 'death': {
        const t = clamp(this.stateTime / 0.6, 0, 1);
        this.body.rotation.z = Math.PI * easeOut(t); // flips onto its back
        this.body.position.y = 0.3 * easeOut(t);
        fixed = [1.2, 1.2, 1.2, 1.2];
        break;
      }
    }

    this.bodyP.position.set(bx, by, 0);
    this.bodyP.rotation.x = brx;
    this.bodyP.scale.set(1, sy, sz);
    this.head.rotation.x = hrx;
    this.tail.rotation.y = trot;
    const phase = [0, Math.PI, Math.PI, 0];
    this.legs.forEach((leg, i) => {
      leg.rotation.x = fixed ? fixed[i] : Math.sin(T * spd + phase[i]) * amp;
    });
  }
}
