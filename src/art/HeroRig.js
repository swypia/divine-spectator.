import Phaser from 'phaser';

const lerp = Phaser.Math.Linear;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

const SKIN = 0xf0c8a0, HAIR = 0x1a1a2e, JACKET = 0x23306b, JACKET_LIGHT = 0x3a4fa8;
const SCARF = 0xd9435a, JEANS = 0x2c3257, JEANS_DARK = 0x1d2140, SHOE = 0x12121c;

// The hero, built from separate moving parts (legs, arms, body, head, sword).
// Origin (0,0) is at the hero's feet; shapes extend upward. Facing right by default.
// Call update() every frame to pose the parts for walking, running, attacking...
export default class HeroRig {
  constructor(scene, x, y) {
    this.scene = scene;
    this.root = scene.add.container(x, y);

    this.legBack = this.makeLeg(-6, JEANS_DARK);
    this.legFront = this.makeLeg(6, JEANS);

    this.upper = scene.add.container(0, -28); // everything above the hips
    this.armBack = this.makeArm(-10, 0x1b2658, false);
    this.upper.add(this.armBack);
    this.upper.add(this.makeTorso());
    this.upper.add(this.makeHead());
    this.armFront = this.makeArm(11, JACKET, true);
    this.upper.add(this.armFront);

    this.aura = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.glow = null;

    this.root.add([this.legBack, this.legFront, this.upper, this.aura]);
  }

  makeLeg(x, color) {
    const c = this.scene.add.container(x, -26);
    const g = this.scene.add.graphics();
    g.fillStyle(color, 1).fillRoundedRect(-4.5, 0, 9, 20, 4);
    g.fillStyle(SHOE, 1).fillRoundedRect(-5, 17, 14, 9, 4);
    c.add(g);
    return c;
  }

  makeTorso() {
    const g = this.scene.add.graphics();
    g.fillStyle(JACKET, 1).fillRoundedRect(-13, -32, 26, 34, 9);
    g.fillStyle(JACKET_LIGHT, 0.8).fillRoundedRect(-13, -32, 10, 34, 9);
    g.fillStyle(0x151a3a, 1).fillRect(-13, -4, 26, 4);
    g.lineStyle(2, 0xaab8ff, 0.55).lineBetween(3, -28, 3, -5);
    // scarf
    g.fillStyle(SCARF, 1).fillRoundedRect(-12, -37, 24, 9, 4);
    g.fillTriangle(-12, -34, -24, -22, -11, -26);
    return g;
  }

  makeHead() {
    const c = this.scene.add.container(0, -46);
    const g = this.scene.add.graphics();
    g.fillStyle(HAIR, 1).fillEllipse(-8, 0, 12, 16); // hair at the back
    g.fillStyle(SKIN, 1).fillCircle(0, 0, 12);
    g.fillStyle(HAIR, 1).fillEllipse(-1, -7, 27, 15); // top hair
    g.fillTriangle(2, -12, 14, -4, 6, -3); // fringe
    g.fillStyle(0xffffff, 1).fillCircle(5, 2, 2.8);
    g.fillStyle(0x2a3a7a, 1).fillCircle(6, 2, 1.5);
    c.add(g);
    return c;
  }

  makeArm(x, color, withSword) {
    const c = this.scene.add.container(x, -26);
    const g = this.scene.add.graphics();
    g.fillStyle(color, 1).fillRoundedRect(-4, 0, 8, 18, 4);
    g.fillStyle(SKIN, 1).fillCircle(0, 20, 4.2);
    c.add(g);
    if (withSword) {
      const sword = this.scene.add.container(0, 20);
      const s = this.scene.add.graphics();
      s.fillStyle(0x4aa8ff, 0.25).fillRoundedRect(-6, 2, 12, 44, 5); // glow
      s.fillStyle(0xbfe6ff, 1).fillRoundedRect(-2.5, 2, 5, 38, 2); // blade
      s.fillStyle(0xffffff, 1).fillRect(-0.8, 5, 1.6, 33);
      s.fillTriangle(-2.5, 40, 2.5, 40, 0, 48);
      s.fillStyle(0xd9b04a, 1).fillRoundedRect(-7, -1, 14, 4, 2); // guard
      s.fillStyle(0x6b4a1a, 1).fillRect(-1.6, -7, 3.2, 7); // grip
      sword.add(s);
      c.add(sword);
      c.sword = sword;
    }
    return c;
  }

  // A coloured aura for hit-flashes
  setGlow(color, alpha = 0.5) {
    this.glow = color === null ? null : { color, alpha };
    this.aura.clear();
    if (!this.glow) return;
    for (let i = 0; i < 3; i++) {
      this.aura.fillStyle(color, alpha * (0.55 - 0.15 * i));
      this.aura.fillEllipse(0, -44, 44 + i * 10, 96 + i * 10);
    }
  }

  flash(color, ms) {
    this.setGlow(color, 0.9);
    this.scene.time.delayedCall(ms, () => this.root.active && this.setGlow(null));
  }

  // o: { moving, sprint, attackT (0..1 while swinging, else -1), facing (1 or -1), dead }
  update(time, o) {
    const w = o.moving ? 1 : 0;
    const ph = time / (o.sprint ? 90 : 135);
    const s = Math.sin(ph) * w;

    this.root.scaleX = o.facing;
    this.root.rotation = o.dead ? 1.45 : 0;

    // Legs and body bob
    this.legFront.rotation = s * 0.7;
    this.legBack.rotation = -s * 0.7;
    const bob = Math.abs(Math.cos(ph)) * 3 * w;
    const breath = Math.sin(time / 450) * 1.1 * (1 - w);
    this.upper.y = -28 - bob + breath;
    this.upper.rotation = o.sprint ? 0.14 : o.moving ? 0.05 : 0;

    // Arms
    this.armBack.rotation = 0.15 - s * 0.6;
    let armR = -0.35 + s * 0.35;
    let swordR = -1.9;

    // Sword swing: raise up and back, chop forward, return to ready
    const t = o.attackT;
    if (t >= 0 && t < 1) {
      if (t < 0.3) {
        const k = easeOut(t / 0.3);
        armR = lerp(-0.35, -3.1, k);
        swordR = lerp(-1.9, -0.6, k);
      } else if (t < 0.7) {
        const k = easeOut((t - 0.3) / 0.4);
        armR = lerp(-3.1, -1.0, k);
        swordR = -0.6;
      } else {
        const k = (t - 0.7) / 0.3;
        armR = lerp(-1.0, -0.35, k);
        swordR = lerp(-0.6, -1.9, k);
      }
      this.upper.rotation += Math.sin(t * Math.PI) * 0.2;
    }
    this.armFront.rotation = armR;
    this.armFront.sword.rotation = swordR;
  }
}
