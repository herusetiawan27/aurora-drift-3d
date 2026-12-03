// main.js — AURORA DRIFT 3D entry point: builds the world, owns the race
// state machine (title -> countdown -> racing -> finish), the chase
// camera, drift spray particles and the per-frame render loop.

import { createGlContext, Renderer } from './glscene.js';
import { mat4Perspective, mat4LookAt, mat4Multiply, mat4Identity, mat4Compose, lerpAngle, clamp } from './glmath.js';
import { Track, buildTrackMeshes } from './track.js';
import { buildSceneryMesh, buildAuroraMesh, Snowfall } from './scenery.js';
import { buildCarMesh, buildHeadlightConeMesh } from './cars.js';
import { createCarState, stepCarPhysics, updateRaceProgress, resolveCarCollision } from './physics.js';
import { createAiDriver, stepAiDriver } from './ai.js';
import { createInputState, bindKeyboard, bindTouchControls } from './input.js';
import { RaceAudio } from './audio.js';
import { Hud } from './hud.js';
import { stageShotScene, placeCarAtProgress } from './shots.js';
import { makeRng } from './random.js';
import { PLAYER_LIVERY, RIVALS, TOTAL_LAPS } from './config.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shotName = params.get('shot');

const canvas = document.getElementById('game-canvas');
const gl = createGlContext(canvas);
const renderer = new Renderer(gl);
const IDENTITY = mat4Identity();

const track = new Track();
const trackMeshes = buildTrackMeshes(gl, track);
const scenery = buildSceneryMesh(gl, track, seed);
const auroraMesh = buildAuroraMesh(gl);
const coneMesh = buildHeadlightConeMesh(gl);

const playerCarMesh = buildCarMesh(gl, PLAYER_LIVERY, 0);
const rivalMeshes = RIVALS.map((rival, i) => buildCarMesh(gl, rival, (i + 1) % 3));

const input = createInputState();
bindKeyboard(input);
bindTouchControls(input, document.getElementById('touch-controls'));
const audio = new RaceAudio();
const hud = new Hud(document.body);

const snowfall = new Snowfall(420, seed);
const stars = buildStars(seed);

let player;
let drivers;
let allCars;
let mode = 'title';
let countdownTime = 0;
let lastBeep = 4;
let raceClock = 0;
let paused = false;
let cameraYaw = 0;
let cameraLock = false;
let cameraPos = [0, 30, 90];
let elapsed = 0;

// Drift spray: a fixed pool of snow particles kicked up by sliding tyres.
const SPRAY_MAX = 260;
const sprayPositions = new Float32Array(SPRAY_MAX * 3);
const spraySizes = new Float32Array(SPRAY_MAX);
const sprayPool = [];
for (let i = 0; i < SPRAY_MAX; i++) {
  sprayPool.push({ life: 0, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0 });
  spraySizes[i] = 1.3 + (i % 4) * 0.45;
}
let sprayCursor = 0;
const sprayRng = makeRng(seed * 97 + 5);

function spawnSpray(car, count) {
  const backX = -Math.sin(car.visualHeading);
  const backZ = -Math.cos(car.visualHeading);
  for (let n = 0; n < count; n++) {
    const p = sprayPool[sprayCursor];
    sprayCursor = (sprayCursor + 1) % SPRAY_MAX;
    const side = sprayRng() > 0.5 ? 0.9 : -0.9;
    const rightX = Math.cos(car.visualHeading), rightZ = -Math.sin(car.visualHeading);
    p.x = car.x + backX * 1.9 + rightX * side;
    p.z = car.z + backZ * 1.9 + rightZ * side;
    p.y = 0.4;
    p.vx = backX * (2 + sprayRng() * 4) + rightX * side * (1 + sprayRng() * 2);
    p.vz = backZ * (2 + sprayRng() * 4) + rightZ * side * (1 + sprayRng() * 2);
    p.vy = 2 + sprayRng() * 3.4;
    p.life = 0.55 + sprayRng() * 0.5;
  }
}

function updateSpray(dt) {
  for (let i = 0; i < SPRAY_MAX; i++) {
    const p = sprayPool[i];
    if (p.life > 0) {
      p.life -= dt;
      p.vy -= 7.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.15, p.y + p.vy * dt);
      p.z += p.vz * dt;
    } else {
      p.y = -10;
    }
    sprayPositions[i * 3] = p.x;
    sprayPositions[i * 3 + 1] = p.y;
    sprayPositions[i * 3 + 2] = p.z;
  }
}

function buildStars(starSeed) {
  const rng = makeRng(starSeed * 131 + 3);
  const count = 260;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 330 + rng() * 160;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = 45 + rng() * 190;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    sizes[i] = 1.4 + rng() * 2.2;
  }
  return { positions, sizes };
}

function freshCar(x, z, heading) {
  const car = createCarState(x, z, heading);
  car.trackLength = track.length;
  car.armedLap = false;
  car.nextSector = 0;
  car.raceProgress = 0;
  return car;
}

function resetRace() {
  player = freshCar(0, 0, 0);
  // Grid: two columns behind the start line, player at the back.
  const grid = [
    { progress: -9, lateral: -2.6 }, { progress: -9, lateral: 2.6 },
    { progress: -17, lateral: -2.6 }, { progress: -17, lateral: 2.6 },
    { progress: -25, lateral: -2.6 }, { progress: -25, lateral: 2.6 },
  ];
  drivers = RIVALS.map((rival, i) => {
    const car = freshCar(0, 0, 0);
    const spot = grid[i];
    placeCarAtProgress(car, track, spot.progress, spot.lateral, 0);
    car.raceProgress = spot.progress; // signed grid order from frame zero
    car.lapStartTime = 0;
    return createAiDriver(car, rival, (i % 3 - 1) * 1.7);
  });
  const playerSpot = grid[5];
  placeCarAtProgress(player, track, playerSpot.progress, playerSpot.lateral, 0);
  player.raceProgress = playerSpot.progress;
  player.lapStartTime = 0;
  allCars = [player, ...drivers.map((d) => d.car)];
  raceClock = 0;
  // Start at exactly 3.0 so Math.ceil shows 3-2-1 (never 4); lastBeep = 4
  // is a "nothing beeped yet" sentinel so the 3 still gets its beep.
  countdownTime = 3.0;
  lastBeep = 4;
  paused = false;
  hud.setPaused(false);
}

function computePosition() {
  let position = 1;
  for (const driver of drivers) {
    const other = driver.car;
    if (other.finished && !player.finished) position++;
    else if (!other.finished && !player.finished && other.raceProgress > player.raceProgress) position++;
    else if (other.finished && player.finished && other.finishTime < player.finishTime) position++;
  }
  return position;
}

function buildStandings() {
  const entries = [
    { name: 'YOU', isPlayer: true, finished: player.finished, finishTime: player.finishTime, progress: player.raceProgress },
    ...drivers.map((d) => ({ name: d.name, isPlayer: false, finished: d.car.finished, finishTime: d.car.finishTime, progress: d.car.raceProgress })),
  ];
  entries.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  return entries;
}

function startRaceFromGesture() {
  audio.start();
  resetRace();
  hud.hideTitle();
  mode = 'countdown';
}

function finishRace() {
  mode = 'finish';
  audio.finishJingle();
  audio.setEngine(0, false);
  hud.showFinish(buildStandings(), player.bestLapTime);
}

function stepRace(dt) {
  raceClock += dt;
  player.raceTime = raceClock;
  stepCarPhysics(player, input, dt, track);
  updateRaceProgress(player, raceClock);
  if (player.driftAmount > 0.4 && Math.abs(player.speed) > 6) spawnSpray(player, 2);
  if (player.offTrack && Math.abs(player.speed) > 8) spawnSpray(player, 1);
  for (const driver of drivers) {
    stepAiDriver(driver, dt, track, allCars, player.raceProgress, raceClock);
    if (driver.car.driftAmount > 0.4 && Math.abs(driver.car.speed) > 6) spawnSpray(driver.car, 1);
  }
  for (let i = 0; i < allCars.length; i++) {
    for (let j = i + 1; j < allCars.length; j++) {
      resolveCarCollision(allCars[i], allCars[j]);
    }
  }
  hud.updateRace(player, computePosition(), raceClock);
  audio.setEngine(clamp(Math.abs(player.speed) / 46, 0, 1), player.driftAmount > 0.4);
  if (player.finished) finishRace();
}

function handleMetaKeys() {
  if (input.startPressed) {
    input.startPressed = false;
    if (mode === 'title' || mode === 'finish') startRaceFromGesture();
  }
  if (input.restartPressed) {
    input.restartPressed = false;
    if (mode === 'racing' || mode === 'finish' || mode === 'countdown') startRaceFromGesture();
  }
  if (input.pausePressed) {
    input.pausePressed = false;
    if (mode === 'racing') {
      paused = !paused;
      hud.setPaused(paused);
    }
  }
  if (input.mutePressed) {
    input.mutePressed = false;
    hud.setMuted(audio.toggleMute());
  }
}

// Chase camera: trails behind the car, swings wider while drifting.
function updateCamera(dt) {
  if (mode === 'title') {
    const start = track.samples[0];
    const angle = elapsed * 0.11;
    cameraPos = [start.x + Math.cos(angle) * 30, 11, start.z + Math.sin(angle) * 30];
    return [start.x, 1.5, start.z];
  }
  const focus = player;
  const heading = focus.visualHeading;
  if (!cameraLock) {
    cameraYaw = lerpAngle(cameraYaw, heading, Math.min(1, dt * (mode === 'shot' ? 60 : 3.2)));
  }
  const back = 11.5 + Math.abs(focus.speed) * 0.05;
  const desired = [
    focus.x - Math.sin(cameraYaw) * back,
    4.8 + Math.abs(focus.speed) * 0.012,
    focus.z - Math.cos(cameraYaw) * back,
  ];
  const snap = mode === 'shot' ? 1 : Math.min(1, dt * 7);
  cameraPos = [
    cameraPos[0] + (desired[0] - cameraPos[0]) * snap,
    cameraPos[1] + (desired[1] - cameraPos[1]) * snap,
    cameraPos[2] + (desired[2] - cameraPos[2]) * snap,
  ];
  return [focus.x + Math.sin(cameraYaw) * 7, 1.6, focus.z + Math.cos(cameraYaw) * 7];
}

function drawCar(car, mesh) {
  const model = mat4Compose(car.x, 0.06, car.z, car.visualHeading, 1, 1, 1);
  renderer.drawMesh(mesh, model, {});
  // Headlight cones, angled slightly down the road.
  for (const side of [-0.55, 0.55]) {
    const fx = Math.sin(car.visualHeading), fz = Math.cos(car.visualHeading);
    const rx = fz, rz = -fx;
    const coneModel = mat4Compose(
      car.x + fx * 2.1 + rx * side, 0.62, car.z + fz * 2.1 + rz * side,
      car.visualHeading, 1, 1, 1,
    );
    renderer.drawMesh(coneMesh, coneModel, { alpha: 0.13, depthWrite: false, glow: 0.4 });
  }
}

function render(lookTarget) {
  const aspect = canvas.width / canvas.height;
  const proj = mat4Perspective(1.15, aspect, 0.1, 1200);
  const view = mat4LookAt(cameraPos, lookTarget, [0, 1, 0]);
  const viewProj = mat4Multiply(proj, view);
  renderer.beginFrame(viewProj, elapsed);
  renderer.drawMesh(trackMeshes.ground, IDENTITY, {});
  renderer.drawMesh(trackMeshes.ribbon, IDENTITY, {});
  renderer.drawMesh(trackMeshes.props, IDENTITY, {});
  renderer.drawMesh(scenery.mesh, IDENTITY, {});
  const auroraModel = mat4Compose(Math.sin(elapsed * 0.07) * 9, Math.sin(elapsed * 0.13) * 2, 0, 0, 1, 1, 1);
  renderer.drawMesh(auroraMesh, auroraModel, { alpha: 0.32, depthWrite: false, glow: 0.5 + Math.sin(elapsed * 0.8) * 0.25 });
  if (player) drawCar(player, playerCarMesh);
  if (drivers) drivers.forEach((driver, i) => drawCar(driver.car, rivalMeshes[i]));
  renderer.drawPoints(stars.positions, stars.sizes, [0.9, 0.95, 1], 0.85);
  renderer.drawPoints(snowfall.positions, snowfall.sizes, [1, 1, 1], 0.8);
  renderer.drawPoints(sprayPositions, spraySizes, [0.92, 0.96, 1], 0.75);
}

function resize() {
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.floor(window.innerWidth * scale);
  canvas.height = Math.floor(window.innerHeight * scale);
}
window.addEventListener('resize', resize);
resize();

// Boot: either a live title screen or a staged screenshot scene.
resetRace();
if (shotName) {
  mode = 'shot';
  cameraYaw = player.visualHeading;
  stageShotScene(shotName, {
    track, player, drivers, hud,
    setRaceClock: (value) => { raceClock = value; },
    setCameraYaw: (value) => { cameraYaw = value; cameraLock = true; },
    spawnSpray,
  });
} else {
  hud.showTitle();
}

let lastTimestamp = performance.now();
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  let dt = Math.min((now - lastTimestamp) / 1000, 0.05);
  lastTimestamp = now;
  if (dt <= 0) dt = 0.016;
  elapsed += dt;

  handleMetaKeys();

  if (mode === 'countdown') {
    countdownTime -= dt;
    const whole = Math.ceil(countdownTime);
    if (whole !== lastBeep && whole >= 1) {
      lastBeep = whole;
      audio.beep(false);
    }
    hud.setCountdown(countdownTime > 0.4 ? String(Math.max(whole, 1)) : 'GO!');
    if (countdownTime <= 0) {
      hud.setCountdown('');
      mode = 'racing';
      for (const car of allCars) car.lapStartTime = 0;
      raceClock = 0;
      audio.beep(true);
      hud.flashMessage('GO!', 700);
    }
  } else if (mode === 'racing' && !paused) {
    stepRace(dt);
  } else if (mode === 'shot' && shotName === 'drift') {
    spawnSpray(player, 2);
  }

  const focusX = player ? player.x : 0;
  const focusZ = player ? player.z : 0;
  snowfall.update(dt, focusX, focusZ, elapsed);
  updateSpray(dt);
  const lookTarget = updateCamera(dt);
  render(lookTarget);
  window.__auroraState = {
    mode,
    speed: player ? player.speed : 0,
    kmh: player ? Math.abs(player.speed) * 3.6 : 0,
    lap: player ? player.lap : 0,
    offTrack: player ? player.offTrack : false,
    position: drivers ? computePosition() : 6,
    drawCalls: renderer.drawCalls,
  };
  if (shotName) window.__shotReady = true;
}
requestAnimationFrame(frame);
