// Creates an invisible physics body for a character. The visible, animated
// character (a "rig") is drawn separately and just follows this body's position.
// The body sits at the character's feet, which is what you want in a top-down game.
export function makeHitbox(scene, x, y, radius) {
  const s = scene.physics.add.sprite(x, y, 'hitbox');
  s.setVisible(false);
  s.body.setCircle(radius, s.width / 2 - radius, s.height / 2 - radius);
  s.setCollideWorldBounds(true);
  return s;
}
