import Phaser from 'phaser';

// A shared "message board". Systems announce things ("notify") and other
// systems listen, so they don't need to know about each other.
// Later: 'enemy-killed', 'level-up', 'quest-progress', 'divine-message'...
export const bus = new Phaser.Events.EventEmitter();
