# HELLBOUND — Layer I: The Gate

A fast first-person action game built with three.js. All textures, models, sound effects and music are generated in code.

## Play
Open `dist/index.html` in a modern browser (Chrome, Edge or Firefox).

## Build from source
```bash
npm install
node build.mjs
```
This bundles `src/` into a single self-contained `dist/index.html`.

## Layout
- `src/core` — settings, input, utilities
- `src/world` — physics, navigation, level runtime, props
- `src/render` — textures, materials, lights, particles, post-processing
- `src/audio` — synthesized sound effects, music and ambience
- `src/game` — player, weapons, enemies, the Gatekeeper, gore, combat, game loop
- `src/levels` — Layer I layout, opening cutscene, layer registry
- `src/ui` — HUD and menus
