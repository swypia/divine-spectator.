import Phaser from 'phaser';

// Draws the static art (floor, pillar, shrine, shadow) in code and stores it
// as textures. The animated characters live in HeroRig.js and CrawlerRig.js.
export function generateTextures(scene) {
  const g = scene.make.graphics({ x: 0, y: 0, add: false });

  // Tiny invisible box used for physics hit-boxes
  g.fillStyle(0xffffff, 1).fillRect(0, 0, 4, 4);
  g.generateTexture('hitbox', 4, 4);
  g.clear();

  // Soft ground shadow
  g.fillStyle(0x000000, 0.35).fillEllipse(32, 12, 62, 22);
  g.fillStyle(0x000000, 0.35).fillEllipse(32, 12, 44, 15);
  g.generateTexture('shadow', 64, 24);
  g.clear();

  makeFloor(g);
  makePillar(g);
  makeShrine(g);

  g.destroy();
}

function makeFloor(g) {
  const rnd = new Phaser.Math.RandomDataGenerator(['divine-floor']);
  const S = 256, H = 128;
  g.fillStyle(0x0b0b16, 1).fillRect(0, 0, S, S); // gaps between slabs
  const shades = [0x171830, 0x1b1c38, 0x15162c, 0x1a1b36];

  // Four slabs; the 2px margin on each side makes the tile repeat seamlessly
  for (let i = 0; i < 4; i++) {
    const sx = (i % 2) * H, sy = Math.floor(i / 2) * H;
    g.fillStyle(shades[i], 1).fillRect(sx + 2, sy + 2, H - 4, H - 4);
    g.lineStyle(1, 0x2e3260, 0.4).strokeRect(sx + 2.5, sy + 2.5, H - 5, H - 5);

    // speckles
    for (let n = 0; n < 30; n++) {
      const x = sx + rnd.between(6, H - 8), y = sy + rnd.between(6, H - 8);
      const light = rnd.frac() > 0.5;
      g.fillStyle(light ? 0x3a3d78 : 0x07070f, 0.12 + rnd.frac() * 0.12)
        .fillRect(x, y, rnd.between(1, 3), rnd.between(1, 3));
    }

    // a crack
    if (i !== 3) {
      let x = sx + rnd.between(20, H - 20), y = sy + rnd.between(20, H - 20);
      g.lineStyle(1.5, 0x07070f, 0.8);
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x = Phaser.Math.Clamp(x + rnd.between(-14, 14), sx + 8, sx + H - 8);
        y = Phaser.Math.Clamp(y + rnd.between(6, 16), sy + 8, sy + H - 8);
        g.lineTo(x, y);
      }
      g.strokePath();
    }
  }

  // One faint glowing rune in the last slab
  const cx = H + H / 2, cy = H + H / 2;
  g.lineStyle(2, 0x4a7dff, 0.32).strokeCircle(cx, cy, 24);
  g.lineStyle(1.5, 0x4a7dff, 0.22).strokeCircle(cx, cy, 15);
  g.lineStyle(2, 0x4a7dff, 0.3);
  g.beginPath();
  g.moveTo(cx - 24, cy).lineTo(cx + 24, cy);
  g.moveTo(cx, cy - 24).lineTo(cx, cy + 24);
  g.strokePath();

  g.generateTexture('floor', S, S);
  g.clear();
}

function makePillar(g) {
  // 64 x 96 texture, base of the pillar at y ~ 86
  g.fillStyle(0x000000, 0.4).fillEllipse(32, 86, 56, 16);
  g.fillStyle(0x2a2a4c, 1).fillRoundedRect(8, 76, 48, 12, 4); // foot block
  // column body in three shaded bands
  g.fillStyle(0x4a4a7a, 1).fillRect(14, 26, 14, 54);
  g.fillStyle(0x5d5d98, 1).fillRect(28, 26, 12, 54);
  g.fillStyle(0x33335c, 1).fillRect(40, 26, 10, 54);
  // top cap
  g.fillStyle(0x33335c, 1).fillEllipse(32, 26, 38, 14);
  g.fillStyle(0x7a7ac0, 1).fillEllipse(32, 24, 38, 14);
  g.fillStyle(0x3a3a68, 1).fillEllipse(32, 24, 26, 9);
  // glowing rune carved into the stone
  g.fillStyle(0x6f8cff, 0.95).fillRect(30, 44, 4, 16).fillRect(25, 50, 14, 4);
  g.fillStyle(0x6f8cff, 0.25).fillCircle(32, 52, 12);
  g.generateTexture('pillar', 64, 96);
  g.clear();
}

function makeShrine(g) {
  // 72 x 90 texture, base at y ~ 84
  g.fillStyle(0x000000, 0.4).fillEllipse(36, 82, 60, 16);
  g.fillStyle(0x2f2f55, 1).fillRoundedRect(8, 70, 56, 14, 5);
  g.fillStyle(0x3d3d6b, 1).fillRoundedRect(16, 54, 40, 20, 5);
  g.fillStyle(0x4b4b82, 1).fillRoundedRect(25, 38, 22, 20, 4);
  // floating golden orb with halo
  g.fillStyle(0xffd76a, 0.14).fillCircle(36, 24, 26);
  g.fillStyle(0xffd76a, 0.3).fillCircle(36, 24, 17);
  g.fillStyle(0xffd76a, 1).fillCircle(36, 24, 10);
  g.fillStyle(0xfff3c4, 1).fillCircle(36, 24, 5);
  g.lineStyle(2, 0xffe9a8, 0.8).strokeEllipse(36, 24, 40, 12);
  g.generateTexture('shrine', 72, 90);
  g.clear();
}
