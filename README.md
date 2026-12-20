# Divine Spectator

System-based fantasy action RPG. Phaser 3 + Vite. Single-player, offline.

## Run it

1. Install Node.js (LTS) from nodejs.org if you don't have it.
2. In this folder, run:

       npm install
       npm run dev

3. Open the address it prints (usually http://localhost:5173).
   To try it on your phone, open the "Network" address it prints while your
   phone is on the same Wi-Fi.

## Controls

- Move: WASD or arrow keys, or the left half of the screen on touch devices
- Sprint: hold SHIFT, or the RUN button on touch
- Attack: SPACE or J, or the ATK button on touch
- Interact: E, or the USE button on touch (stand near the glowing shrine)
- ESC: back to the menu (progress is saved)

## Folder guide

    src/core/      config numbers, event bus, save manager
    src/scenes/    Boot (placeholder art), Menu, Game (world), UI (HUD/touch)
    src/art/       textures.js (floor, pillar, shrine), HeroRig.js, CrawlerRig.js (animated characters)
    src/entities/  Enemy.js (monster AI)
    src/systems/   stats.js (levels, damage maths); later: loot, quests, divine
    src/data/      enemies.js; later: items, skills, gods

All art is generated in code in `src/scenes/BootScene.js`. To replace a
texture later, load a PNG with the same key ('player', 'floor', 'pillar',
'shrine') and delete its drawing code. Nothing else needs to change.

## Art

All art is drawn in code: characters are built from separate moving parts
(legs, arms, sword...) so they animate smoothly. To restyle a character, edit
its file in `src/art/`.

## Saving

Autosaves every 5 seconds, when you leave the scene, and when the tab is hidden.
The previous good save is kept as a backup in case the main one is damaged.
