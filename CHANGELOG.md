# HELLBOUND changelog

Versions are `X.YY.ZZ`:
- **0.00.XX** — small / medium updates and hotfixes
- **0.XX.00** — big / major updates (patch resets to 00)
- **X.00.00** — new full releases (minor and patch reset to 00)

## 0.06.04 — 2026-12-07 · Brightness pass
- The game was far too dark: on average the screen sat at 6–12 out of 255, with 75–96% of pixels near-black.
  It now averages about 40–46 on every preset, with roughly 15–40% near-black, and the infernal red mood is kept.
- Root cause: the generated stone, ground, wood and tile textures were authored almost black (stone averaged ~50/255).
  They are now lifted on a curve that brightens dark surfaces most and keeps every texture's hue.
- Brighter, less saturated ambient light; stronger sun; slightly higher exposure; lighter fog and sky so distant
  shapes read as silhouettes instead of vanishing into black
- The lower presets (fewer dynamic lights, no reflections) get extra ambient light so they are not darker than High
- More ambient light in the Chapel of Ash and the Pit of Chains
- Toned down the red-and-black floor tiles, which turned neon once lit properly
- New **Brightness** slider in Settings → Graphics (50%–200%) for dim or bright screens

## 0.06.03 — 2026-12-07 · Hotfix
- Fix: softlock in the Chapel of Ash. Taking the weapon from the altar spawned most of the fight on top of the chapel
  roof, out of sight and out of reach, so the wave never ended and the doors stayed sealed.
- Fix: one Courtyard Thrall spawned on top of a gibbet and two Pit of Chains Acolytes on top of a 22 m tower
- Enemies now always spawn on the floor the player is fighting on, and are nudged out of walls and props
- Failsafe: an enemy that cannot find the player for 14 seconds during a fight is pulled back into the arena
- During a fight the objective line counts the enemies left ("Slay the damned — 3 remain")
- If a fight stalls, red markers point to the remaining enemies (also when they are behind you)
- When a fight opens the way forward, the objective says where to go and a gold marker shows the exit
- Gargoyles stay under ceilings instead of pressing into them

## 0.06.02 — 2026-12-07 · Hotfix
- Fix: black screen on the Low and Very Low presets (most Chromebooks). The colour-grading shader reused a function
  name that three.js also defines whenever that pass draws straight to the screen, so it failed to compile.
- If a graphics shader ever fails on a device, post-processing now switches off automatically instead of going black
- Unexpected errors show a small on-screen message instead of failing silently

## 0.06.01 — 2026-12-07
- Version numbering: the version is shown on the main menu and pause screen
- Added this changelog

## 0.06.00 — 2026-12-04 · Performance overhaul
- Graphics preset picked automatically from the GPU on first launch (Chromebooks cap at Low)
- Dynamic resolution keeps the frame rate up (Settings → Graphics)
- Fog culling, merged enemy meshes, instanced blood decals: draw calls roughly halved
- Particles update only live entries; sky drawn last with lighter noise; one fewer post pass
- Cheaper shading, lights, shadows and bloom on the lower presets; lighter audio reverb on weak devices
- HUD only touches the DOM when a value changes
- Fix: sub-bass from fast kick drums pumped the compressor and squashed the phase 3 boss music
- Soundtrack exported to `media/soundtrack/`

## 0.05.00 — 2026-12-04 · Graphic executions
- Per-execution dismemberment: torn in half, skull burst, heart ripped out and crushed, impaled
- Stump blood fountains, bone shards, pooled decals, blood running down the screen
- Gore setting (Full / Reduced)
- Fix: stagger glow no longer washes enemies out; health orbs no longer fly into the camera; area titles no longer overlap

## 0.04.00 — 2026-12-04 · Graphics options and cinematic opening
- Presets Potato, Very Low, Low, Medium, High, Ultra plus Custom; tabbed settings
- Render resolution, shadows, lights, particles, material detail, texture filtering, post-processing, bloom, FXAA, film grain, FPS limit
- New 30-second, seven-shot opening cutscene with narration, letterbox and a comet arrival

## 0.03.00 — 2026-12-03 · Impact frames
- Realtime impact frames: inked two-tone silhouettes, speed lines, polarity flips, red frames when you are hit hard
- Screen-space shockwave, camera punch and sub-bass hits on heavy attacks
- Impact Frames toggle for photosensitive players

## 0.02.00 — 2026-12-03 · Momentum movement
- Always-fast running, 3-charge dash with invulnerability, dash-jump
- Slide and slide-jump, ground slam and slam bounce, wall jumps and wall sliding
- Enemies and the Gatekeeper retuned for the faster player; invisible walls so jumps cannot skip seals
- Removed the key hint under the Wrath meter

## 0.01.00 — 2026-12-03 · First playable build
- Layer I: The Gate, from the Ashen Causeway to the Gatekeeper's arena
- Weapons: Hellbreaker, Soulreaver, Judgement, Abyssal
- Executions, Wrath meter, three demonic relics and secrets
- Thralls, Acolytes, Gargoyles and Pit Brutes; the three-phase Gatekeeper with a finisher
- Procedural textures, synthesized sound effects and dynamic music
- HUD, main, settings, pause, death and victory menus
