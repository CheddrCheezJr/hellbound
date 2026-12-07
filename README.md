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

## Soundtrack
`media/soundtrack/` holds every piece of in-game music as MP3, rendered offline from the game's own
synthesizer (see `TRACKLIST.txt`). In the game itself all music is generated live.

## Performance
On first launch the game picks a graphics preset for the device (Potato to Ultra) and, by default,
uses dynamic resolution to hold the frame rate. Everything can be changed under Settings → Graphics.
