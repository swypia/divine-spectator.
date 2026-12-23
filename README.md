# Divine Spectator

System-based fantasy action RPG. Three.js (3D, Albion-style fixed camera) + Vite.
Single-player, offline.

## Run it

    npm install
    npm run dev

Open the address it prints. To try it on a phone, use the "Network" address on the
same Wi-Fi. A push to `main` also deploys to GitHub Pages (see .github/workflows).

## Controls

Play in **landscape**. Use the fullscreen button (top right) for the best view.

- Move: WASD / arrows, or the left half of the screen on touch devices
- Sprint: SHIFT, or the RUN button
- Attack: SPACE / J / left click, or the big ATTACK button. Fists by default
- Draw / sheathe sword: Q, or the sword button. The sword is on the hero's back until drawn
- Rift Pulse (area skill, costs MP): F, or the PULSE button
- Potions: 1 (HP) and 2 (MP), or the HP / MP buttons
- Rest at the shrine: E, or the USE button
- **S button (top right)** or TAB / I: the System (status, inventory, the Gods)
- Menu button or ESC: pause, settings, back to home

## Folder guide

    src/core/     config, settings, audio (made by code), fullscreen, input, save manager
    src/game/     Game.js (loop, combat), Enemy.js (AI), dungeon.js + layout.js (the map), physics.js
    src/art/      actors.js (models/animation), hero.js + heroSpec.js (hair, clothes, sword), textures.js
    src/systems/  character.js (level, stats, inventory), gods.js (chat logic), loot.js
    src/data/     enemies.js, items.js, gods.js (all the God lines)
    src/ui/       hud, chat, systemWindow, menus, errors

To change the dungeon edit `ROOMS`/`CORRIDORS` in `src/game/layout.js`. To add items edit
`src/data/items.js`. To add God lines edit `src/data/gods.js`.

## Real 3D models

Put these in `public/models/`:

    hero.glb      the player (humanoid, animated)
    monster.glb   the Rift Crawler (animated)

If a file is missing, a built-in stand-in is used. The menu shows which models loaded
and which animations were recognised (idle, walk, run, attack, hit, death).
Recommended free CC0 sources: Quaternius "Ultimate Monsters" (glTF) and
"Universal Animation Library" (GLB).
