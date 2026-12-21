# Divine Spectator

System-based fantasy action RPG. Three.js (3D, Albion-style fixed camera) + Vite.
Single-player, offline.

## Run it

    npm install
    npm run dev

Open the address it prints. To try it on a phone, use the "Network" address on the
same Wi-Fi. A push to `main` also deploys to GitHub Pages (see .github/workflows).

## Controls

- Move: WASD / arrows, or the left half of the screen on touch devices
- Sprint: SHIFT, or the RUN button
- Attack: SPACE or J, or the ATK button (auto-aims at the nearest enemy)
- Interact: E, or the USE button (stand near the glowing shrine)
- ESC / MENU button: back to the menu (progress is saved)

## Real 3D models

Put these in `public/models/`:

    hero.glb      the player (humanoid, animated)
    monster.glb   the Rift Crawler (animated)

If a file is missing, a built-in stand-in is used. The menu shows which models loaded
and which animations were recognised (idle, walk, run, attack, hit, death).
Recommended free CC0 sources: Quaternius "Ultimate Monsters" (glTF) and
"Universal Animation Library" (GLB).

## Folder guide

    src/core/     config, event bus, input (keyboard + touch), save manager
    src/game/     Game.js (scene, camera, combat), Enemy.js (AI), world.js, physics.js
    src/art/      actors.js (model loading + animation), procedural.js (stand-ins)
    src/systems/  stats.js (levels, damage maths)
    src/data/     enemies.js
    src/ui/       hud.js
    public/models real 3D model files

## Saving

Autosaves every few seconds, on level-up/kills, when leaving the game, and when the
tab is hidden. The previous good save is kept as a backup.
