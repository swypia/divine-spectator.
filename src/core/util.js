// Gives a (scaled) sprite a round hit-box sized in world pixels, sitting near its feet.
// Needed because our art images are large and get scaled down to game size.
export function fitCircleBody(sprite, radius) {
  const k = sprite.scaleX; // world pixels per texture pixel
  const r = radius / k;
  const footShift = (sprite.displayHeight * 0.22) / k;
  sprite.body.setCircle(r, sprite.width / 2 - r, sprite.height / 2 - r + footShift);
}

// Scales a sprite so it is `height` pixels tall in the game world.
export function setSpriteHeight(sprite, height) {
  sprite.setScale(height / sprite.height);
}
