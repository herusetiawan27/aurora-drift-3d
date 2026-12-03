# AURORA DRIFT 3D

A low-poly night ice-circuit racer written in **raw WebGL from scratch** — no Three.js, no engine, no libraries, no network requests. Hand-written matrix math, one lit shader program, merged static geometry, and a field of five AI rivals under the northern lights.

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/herusetiawan27/aurora-drift-3d/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/herusetiawan27/aurora-drift-3d/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

## How to play

Race 3 laps of a frozen circuit at night: a long main straight, a sweeping east curve, a tight north hairpin and west S-curves on the way home. You start last of six — VOLT, MIRA, KOBALT, JUNIPER and ONYX are ahead of you, and gentle rubber-banding keeps the pack close all race.

- Brake early for the hairpin, or hold **drift** and slide through it with snow spraying off the rear tyres.
- Stay on the ice ribbon: the deep snow beside it drags hard and the HUD warns **SNOW — SLOW!**
- Laps only count when you pass all four sector gates in order — no corner cutting.
- The HUD shows LAP, POS, race time, last/best lap and your speed in km/h. Finish for a full standings table.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Accelerate / brake / reverse | W A S D or Arrow keys | GAS / BRAKE buttons |
| Steer | A / D or ◀ ▶ arrows | ◀ ▶ buttons (bottom-left) |
| Drift / handbrake | SPACE | DRIFT button |
| Start race | ENTER | START pill |
| Pause | P | — |
| Restart | R | — |
| Mute | M | — |

Touch controls appear automatically on touch devices and are multi-touch (steer + gas + drift together), feeding the same input state as the keyboard.

## Tech note

- Raw WebGL1 with hand-written vec/mat helpers (`game/src/glmath.js`) and two shader programs written for this game: a Lambert-ish lit program with emissive and fog, and a points program for falling snow, stars and drift spray.
- The circuit is a closed Catmull-Rom spline sampled into a centreline; the ice ribbon, red/white kerbs, glowing-topped barriers, checkered start line and gantry are generated from it. ~300 pines, lamp poles, a grandstand and snow mounds are merged into a single static mesh — the whole scene renders in about 26 draw calls.
- Arcade physics: speed-sensitive steering, handbrake drift with rear-grip drop, deep-snow drag, soft barrier and car-to-car collisions. AI rivals follow the racing line, brake for curvature, avoid each other and rubber-band toward the pack.
- All sound is generated with WebAudio (engine hum that follows speed, countdown beeps, a finish jingle). No audio files, no fonts, no images — everything under `game/` is code.
- Deterministic screenshot scenes live in `game/src/shots.js` (`?shot=start|play|drift|end&seed=1`).

## Run it locally

```sh
node serve.ts          # serves game/ at http://localhost:8093
# or serve the game/ folder with any static file server
```

Hand-in (what the make.fun grader runs):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
