import Phaser from 'phaser';

// The Rift Crawler, built from moving parts: four legs, hunched body, head, tail.
// Origin (0,0) is at its feet. Faces right by default.
// update() poses it based on the AI state (idle, chase, windup, lunge, recover, stagger).
export default class CrawlerRig {
  constructor(scene, x, y) {
    this.scene = scene;
    this.root = scene.add.container(x, y);

    // legs: far ones darker, front pair bigger with claws
    const specs = [
      { x: -18, c: 0x211238, big: false },
      { x: -4, c: 0x2a1745, big: false },
      { x: 10, c: 0x2a1745, big: true },
      { x: 22, c: 0x33195a, big: true },
    ];
    this.legs = specs.map((sp) => this.makeLeg(sp.x, sp.c, sp.big));

    this.tail = this.makeTail();
    this.head = this.makeHead();
    this.body = scene.add.container(0, -24);
    this.body.add([this.tail, this.makeBody(), this.head]);

    this.aura = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.root.add([...this.legs, this.body, this.aura]);
  }

  makeLeg(x, color, big) {
    const c = this.scene.add.container(x, -15);
    const g = this.scene.add.graphics();
    const len = big ? 19 : 16;
    g.fillStyle(color, 1).fillRoundedRect(-3.5, 0, 7, len, 3);
    g.fillStyle(0xcdb6ff, 1).fillTriangle(-4, len - 2, 4, len - 2, 1.5, len + (big ? 9 : 6));
    c.add(g);
    return c;
  }

  makeBody() {
    const g = this.scene.add.graphics();
    g.fillStyle(0x3b1d5a, 1).fillEllipse(0, 0, 68, 40);
    g.fillStyle(0x5a2f8a, 1).fillEllipse(-4, -6, 50, 22);
    // back spines
    g.fillStyle(0x7c4bc4, 1);
    for (let i = 0; i < 5; i++) {
      const x = -24 + i * 12;
      g.fillTriangle(x - 5, -15, x + 5, -15, x, -28 + Math.abs(i - 2) * 2);
    }
    // glowing cracks in the hide
    g.lineStyle(2, 0xd070ff, 0.95);
    g.beginPath();
    g.moveTo(-22, -4).lineTo(-10, 3).lineTo(-1, -6).lineTo(12, 5);
    g.moveTo(6, -12).lineTo(15, -4).lineTo(22, -8);
    g.strokePath();
    g.fillStyle(0xd070ff, 0.25).fillEllipse(-2, 0, 46, 22);
    return g;
  }

  makeHead() {
    const c = this.scene.add.container(31, -3);
    const g = this.scene.add.graphics();
    g.fillStyle(0x2d1550, 1).fillEllipse(4, 8, 24, 11); // jaw
    g.fillStyle(0xffffff, 1);
    for (let i = 0; i < 4; i++) g.fillTriangle(-4 + i * 5, 5, -1 + i * 5, 5, -2.5 + i * 5, 10);
    g.fillStyle(0x4a2680, 1).fillEllipse(0, 0, 32, 26);
    g.fillStyle(0xe9dcff, 1); // horns
    g.fillTriangle(-8, -9, -1, -10, -10, -26);
    g.fillTriangle(2, -11, 10, -8, 14, -25);
    g.fillStyle(0xff4fd8, 0.35).fillCircle(7, -3, 8); // eye glow
    g.fillStyle(0xff4fd8, 1).fillCircle(7, -3, 4);
    g.fillStyle(0xffffff, 1).fillCircle(8, -3, 1.6);
    c.add(g);
    return c;
  }

  makeTail() {
    const c = this.scene.add.container(-31, -2);
    const g = this.scene.add.graphics();
    g.fillStyle(0x3b1d5a, 1).fillTriangle(2, -8, 2, 8, -30, 0);
    g.fillStyle(0x7c4bc4, 1).fillTriangle(-26, -2, -26, 2, -38, -9);
    c.add(g);
    return c;
  }

  setGlow(color, alpha = 0.5) {
    this.aura.clear();
    if (color === null) return;
    for (let i = 0; i < 3; i++) {
      this.aura.fillStyle(color, alpha * (0.55 - 0.15 * i));
      this.aura.fillEllipse(0, -26, 80 + i * 10, 56 + i * 10);
    }
  }

  flash(color, ms) {
    this.setGlow(color, 0.9);
    this.scene.time.delayedCall(ms, () => this.root.active && this.setGlow(null));
  }

  update(time, state, speed, facing) {
    this.root.scaleX = facing;
    const moving = speed > 20;

    let bodyY = -24, bodyX = 0, bodyRot = 0, sx = 1, sy = 1, headRot = 0;
    let tailRot = Math.sin(time / 500) * 0.2;
    let legAmp = 0, legSpeed = 150;
    let legPose = null; // fixed leg angles for special states

    switch (state) {
      case 'idle':
        bodyY += Math.sin(time / 400) * 1.2;
        legAmp = moving ? 0.35 : 0;
        break;
      case 'chase':
        legAmp = 0.8;
        legSpeed = 62;
        bodyY -= Math.abs(Math.sin(time / 62)) * 2.5;
        tailRot = Math.sin(time / 110) * 0.35;
        headRot = Math.sin(time / 125) * 0.06;
        break;
      case 'windup': // crouch and tremble: the telegraph
        bodyY += 5;
        sy = 0.86;
        sx = 1.06;
        bodyX = Math.sin(time / 22) * 1.6;
        headRot = 0.15;
        legPose = [0.5, 0.25, -0.35, -0.6];
        break;
      case 'lunge': // stretched out, claws forward
        bodyRot = -0.22;
        sx = 1.14;
        sy = 0.94;
        headRot = -0.1;
        legPose = [1.0, 0.8, -1.2, -1.4];
        tailRot = 0.4;
        break;
      case 'recover': // spent, vulnerable
        bodyY += 5;
        bodyRot = 0.1;
        headRot = 0.3;
        legPose = [0.2, 0.1, 0, -0.1];
        break;
      case 'stagger': // recoil
        bodyRot = -0.3;
        bodyX = -4;
        headRot = -0.25;
        legPose = [0.4, 0.3, 0.2, 0.1];
        break;
    }

    this.body.setPosition(bodyX, bodyY);
    this.body.rotation = bodyRot;
    this.body.setScale(sx, sy);
    this.head.rotation = headRot;
    this.tail.rotation = tailRot;

    this.legs.forEach((leg, i) => {
      leg.rotation = legPose
        ? legPose[i]
        : Math.sin(time / legSpeed + (i % 2) * Math.PI + i * 0.5) * legAmp;
    });
  }
}
