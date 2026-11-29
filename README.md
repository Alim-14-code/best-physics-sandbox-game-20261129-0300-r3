# ORBITWORKS — Gravity Slingshot Sandbox

[![Competition](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Alim-14-code/best-physics-sandbox-game-20261129-0300-r3/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Alim-14-code/best-physics-sandbox-game-20261129-0300-r3/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

A gravity slingshot physics sandbox for the
[best-physics-sandbox-game-20261129-0300](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
competition on make.fun. Round 3 entry — a second concept leap after
round 2's chain-reaction sandbox: this time the physics itself changes
from rigid-body collisions on a workbench to real N-body gravity in
space, and the verb changes from "place parts, press run, watch" to
"aim, slingshot, pilot".

## How to play

1. **Aim.** Drag from the launch station — pull back like a slingshot.
   The dotted line is a live prediction of your real flight path: it
   bends around every planet, star and black hole, because the preview
   runs the exact same physics step as the flight.
2. **Fly.** Release to launch. While flying, steer with
   <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys —
   thrusters burn limited fuel.
3. **Collect & land.** Fly through every stardust ring, then touch
   down softly on the glowing pad. Too fast, or into a planet, and the
   probe is scrap. Rings, fuel left and time decide your stars.

**Sandbox.** Pick a tool from the toolbar — planet, star, black hole,
asteroid field, stardust ring, landing pad — click the sky to place it,
drag bodies with the Move tool, delete with the trash tool, and set a
new body's mass with the slider. Then launch the probe and watch your
own system fly. Orbit trails trace every moving body.

## What's inside

- 4 built-in levels — *First Light*, *Ringed Giant*, *Twin Suns*,
  *The Maw* — plus a free sandbox mode with a star and two planets
  already in stable orbit.
- A custom N-body gravity engine written for this game
  (`game/src/gravity.js`): Newtonian gravity with softening,
  fixed-timestep (1/120 s) semi-implicit Euler integration, circle
  collision, a landing-speed check, and a trajectory predictor that
  re-uses the flight step so the preview never lies.
- No external physics library, no network requests, no assets to
  download: all art is drawn on canvas, all sound is synthesized with
  WebAudio, system fonts only.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | Page, toolbar, HUD, overlays |
| `game/src/gravity.js` | N-body gravity engine + trajectory prediction |
| `game/src/bodies.js` | Body factory (planet, star, black hole, asteroid, ring, pad, station) + trails |
| `game/src/levels.js` | 4 levels + sandbox preset |
| `game/src/render.js` | Canvas renderer: starfield, bodies, probe, prediction, effects |
| `game/src/input.js` | Pointer + keyboard input |
| `game/src/audio.js` | Synthesized WebAudio sounds + mute |
| `game/src/ui.js` | Toolbar, HUD, overlays |
| `game/src/main.js` | Game state, loop, rules, screenshot shot modes |

## Run it

Serve the `game/` folder statically (for example `npx serve game` or
`python3 -m http.server` inside `game/`) and open `index.html`.
Screenshot scenes are staged with `?shot=cover|build|success|sandbox`
(see `shots.json`).

## License

SPDX-License-Identifier: MIT — see `LICENSE`.
