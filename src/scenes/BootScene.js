import Phaser from 'phaser';
import { generateTextures } from '../art/textures.js';

// Builds all static art in code, then opens the menu.
// (The animated characters are drawn by src/art/HeroRig.js and CrawlerRig.js.)
export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    generateTextures(this);
    this.scene.start('Menu');
  }
}
