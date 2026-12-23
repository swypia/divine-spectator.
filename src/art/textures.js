import * as THREE from 'three';
import { rng } from '../core/util.js';

// All textures are painted by code onto small canvases at startup: no image files needed.

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const shade = (v, a) => `rgb(${Math.round(v * a)},${Math.round((v + 4) * a)},${Math.round((v + 14) * a)})`;

function speckle(g, w, h, r, count, alpha) {
  for (let i = 0; i < count; i++) {
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

// Dark stone bricks for walls
export function brickTexture() {
  const c = canvas(256, 256), g = c.getContext('2d'), r = rng(11);
  g.fillStyle = '#0c0b10';
  g.fillRect(0, 0, 256, 256);
  const rows = 4, bh = 64;
  for (let row = 0; row < rows; row++) {
    const off = row % 2 ? 32 : 0;
    for (let col = -1; col < 4; col++) {
      const x = col * 64 + off, y = row * bh;
      const v = 58 + r() * 30;
      g.fillStyle = shade(v, 1);
      g.fillRect(x + 2, y + 2, 60, bh - 4);
      // top highlight and bottom shadow
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(x + 2, y + 2, 60, 4);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(x + 2, y + bh - 8, 60, 6);
    }
  }
  speckle(g, 256, 256, r, 700, 0.12);
  // damp / moss streaks
  for (let i = 0; i < 6; i++) {
    const x = r() * 256, len = 30 + r() * 80;
    const gr = g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, 'rgba(40,90,60,0.35)');
    gr.addColorStop(1, 'rgba(40,90,60,0)');
    g.fillStyle = gr;
    g.fillRect(x, r() * 100, 5 + r() * 8, len);
  }
  return toTexture(c, { repeat: true });
}

// Floor slabs; `cracked` adds fractures
export function slabTexture(cracked = false) {
  const c = canvas(256, 256), g = c.getContext('2d'), r = rng(cracked ? 77 : 33);
  g.fillStyle = '#09080d';
  g.fillRect(0, 0, 256, 256);
  const v = 66 + r() * 12;
  g.fillStyle = shade(v, 1);
  g.fillRect(4, 4, 248, 248);
  // soft light in the middle of each slab
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 150);
  gr.addColorStop(0, 'rgba(255,255,255,0.06)');
  gr.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = gr;
  g.fillRect(4, 4, 248, 248);
  g.fillStyle = 'rgba(255,255,255,0.08)';
  g.fillRect(4, 4, 248, 3);
  g.fillRect(4, 4, 3, 248);
  speckle(g, 256, 256, r, 900, 0.1);
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = 2;
  const cracks = cracked ? 5 : 1;
  for (let i = 0; i < cracks; i++) {
    let x = r() * 256, y = r() * 256;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (r() - 0.5) * 60;
      y += (r() - 0.5) * 60;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return toTexture(c, { repeat: true });
}

// Glowing magic circle for the floor (transparent background)
export function runeTexture(color = '#7fe9ff') {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(5);
  g.translate(S / 2, S / 2);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 14;
  g.lineWidth = 4;
  for (const rad of [240, 215, 150]) {
    g.beginPath();
    g.arc(0, 0, rad, 0, Math.PI * 2);
    g.stroke();
  }
  // six-pointed star
  g.lineWidth = 3;
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + k * Math.PI / 3 - Math.PI / 2;
      const x = Math.cos(a) * 150, y = Math.sin(a) * 150;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.stroke();
  }
  // ring of runic marks
  g.lineWidth = 3;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.translate(0, -228);
    g.beginPath();
    g.moveTo(-6, -10);
    g.lineTo(r() < 0.5 ? 6 : -6, 0);
    g.lineTo(6, 10);
    if (r() < 0.5) { g.moveTo(-8, 2); g.lineTo(8, 2); }
    g.stroke();
    g.restore();
  }
  g.beginPath();
  g.arc(0, 0, 18, 0, Math.PI * 2);
  g.fill();
  return toTexture(c);
}

export function glowTexture() {
  const c = canvas(128, 128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return toTexture(c);
}

// Hanging cloth banner with a gold emblem
export function bannerTexture(base = '#7a1020') {
  const c = canvas(128, 256), g = c.getContext('2d');
  g.fillStyle = base;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(128, 0);
  g.lineTo(128, 230);
  g.lineTo(64, 256);
  g.lineTo(0, 230);
  g.closePath();
  g.fill();
  const shadow = g.createLinearGradient(0, 0, 0, 256);
  shadow.addColorStop(0, 'rgba(0,0,0,0.5)');
  shadow.addColorStop(0.3, 'rgba(0,0,0,0)');
  shadow.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = shadow;
  g.fill();
  g.strokeStyle = '#d9b04a';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 108, 4);
  g.lineWidth = 5;
  g.beginPath();
  g.arc(64, 110, 34, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(64, 62);
  g.lineTo(64, 160);
  g.moveTo(30, 110);
  g.lineTo(98, 110);
  g.moveTo(64, 62);
  g.lineTo(46, 90);
  g.moveTo(64, 62);
  g.lineTo(82, 90);
  g.stroke();
  g.fillStyle = '#d9b04a';
  g.beginPath();
  g.arc(64, 110, 7, 0, Math.PI * 2);
  g.fill();
  return toTexture(c);
}
