// scenery.js — the night around the circuit: snow pines, lamp poles, a
// grandstand by the start line, aurora ribbons in the sky and falling snow.
// Static props are merged into one mesh; aurora and snow update per frame.

import { MeshBuilder } from './glscene.js';
import { makeRng, pickRange } from './random.js';
import { TRACK_HALF_WIDTH } from './config.js';

const TRUNK = [0.3, 0.2, 0.14];
const PINE_DARK = [0.1, 0.32, 0.24];
const PINE_LIGHT = [0.16, 0.45, 0.32];
const SNOW_CAP = [0.9, 0.94, 1.0];
const POLE = [0.22, 0.26, 0.34];
const LAMP = [1.0, 0.9, 0.65];

export function buildSceneryMesh(gl, track, seed) {
  const rng = makeRng(seed * 7919 + 13);
  const builder = new MeshBuilder();
  let trees = 0;
  // Scatter pines: rejection-sampled so none land on the circuit.
  let guard = 0;
  while (trees < 300 && guard < 6000) {
    guard++;
    const x = pickRange(rng, -230, 230);
    const z = pickRange(rng, -230, 230);
    const near = track.locate(x, z);
    if (Math.abs(near.lateral) < TRACK_HALF_WIDTH + 7 && near.distSq < 1600) continue;
    if (near.distSq < 42 * 42 && Math.abs(near.lateral) < TRACK_HALF_WIDTH + 8) continue;
    const scale = pickRange(rng, 0.8, 1.7);
    addPine(builder, x, z, scale, rng);
    trees++;
  }
  // Lamp poles march along both sides of the track.
  for (let i = 0; i < track.count; i += 9) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      if ((i / 9) % 2 === (side > 0 ? 0 : 1)) continue;
      const dist = TRACK_HALF_WIDTH + 5.2;
      const x = s.x + -s.tz * side * dist;
      const z = s.z + s.tx * side * dist;
      builder.box(x, 3.1, z, 0.16, 3.1, 0.16, POLE, 0, 0);
      builder.box(x, 6.35, z, 0.55, 0.22, 0.55, LAMP, 1, 0);
    }
  }
  addGrandstand(builder, track);
  addSnowMounds(builder, track, rng);
  return { mesh: builder.build(gl), treeCount: trees };
}

function addPine(builder, x, z, scale, rng) {
  const h = 3.4 * scale;
  builder.box(x, h * 0.22, z, 0.22 * scale, h * 0.22, 0.22 * scale, TRUNK, 0, 0);
  const green = rng() > 0.5 ? PINE_DARK : PINE_LIGHT;
  builder.pyramid(x, h * 0.3, z, 1.7 * scale, h * 0.75, green, 0);
  builder.pyramid(x, h * 0.55, z, 1.25 * scale, h * 1.05, green, 0);
  builder.pyramid(x, h * 0.82, z, 0.6 * scale, h * 1.22, SNOW_CAP, 0);
}

function addGrandstand(builder, track) {
  const start = track.samples[6];
  const yaw = Math.atan2(start.tx, start.tz);
  const cx = start.x + -start.tz * (TRACK_HALF_WIDTH + 16);
  const cz = start.z + start.tx * (TRACK_HALF_WIDTH + 16);
  const stand = [0.35, 0.42, 0.6];
  for (let row = 0; row < 4; row++) {
    builder.box(cx - -start.tz * row * 1.6, 0.7 + row * 0.85, cz - start.tx * row * 1.6,
      11, 0.45, 0.8, stand, 0, yaw);
    // Spectator dots: little bright heads along each bench row.
    for (let seat = -5; seat <= 5; seat++) {
      const sx = cx + start.tx * seat * 1.9 - -start.tz * row * 1.6;
      const sz = cz + start.tz * seat * 1.9 - start.tx * row * 1.6;
      const tint = [[0.95, 0.4, 0.4], [0.4, 0.8, 0.95], [0.95, 0.85, 0.4], [0.7, 0.95, 0.6]][Math.abs(seat + row) % 4];
      builder.box(sx, 1.45 + row * 0.85, sz, 0.3, 0.3, 0.3, tint, 0.25, yaw);
    }
  }
  builder.box(cx - -start.tz * 3.4, 5.4, cz - start.tx * 3.4, 12, 0.25, 3.4, [0.15, 0.18, 0.28], 0, yaw);
  for (const end of [-10.5, 10.5]) {
    const px = cx + start.tx * end - -start.tz * 1.6;
    const pz = cz + start.tz * end - start.tx * 1.6;
    builder.box(px, 2.6, pz, 0.3, 2.6, 0.3, POLE, 0, yaw);
  }
}

function addSnowMounds(builder, track, rng) {
  for (let i = 0; i < 46; i++) {
    const x = pickRange(rng, -210, 210);
    const z = pickRange(rng, -210, 210);
    const near = track.locate(x, z);
    if (Math.abs(near.lateral) < TRACK_HALF_WIDTH + 5) continue;
    const r = pickRange(rng, 2.5, 6.5);
    builder.pyramid(x, -0.4, z, r, r * 0.42, SNOW_CAP, 0);
  }
}

// Aurora: three long translucent ribbons high over the northern sky.
export function buildAuroraMesh(gl) {
  const builder = new MeshBuilder();
  const bands = [
    { y: 62, z: -150, color: [0.25, 0.95, 0.55], phase: 0 },
    { y: 74, z: -185, color: [0.3, 0.7, 1.0], phase: 2.1 },
    { y: 54, z: -120, color: [0.65, 0.4, 1.0], phase: 4.2 },
  ];
  const up = [0, 0, 1];
  for (const band of bands) {
    const segments = 36;
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments, t1 = (i + 1) / segments;
      const x0 = -320 + t0 * 640, x1 = -320 + t1 * 640;
      const wave0 = Math.sin(t0 * 9 + band.phase) * 9;
      const wave1 = Math.sin(t1 * 9 + band.phase) * 9;
      const fade = Math.sin(t0 * Math.PI) * 0.5 + 0.5;
      builder.quad(
        [x0, band.y + wave0, band.z + wave0 * 0.4],
        [x1, band.y + wave1, band.z + wave1 * 0.4],
        [x1, band.y - 16 + wave1, band.z + wave1 * 0.4],
        [x0, band.y - 16 + wave0, band.z + wave0 * 0.4],
        up, band.color, 0.85 * fade + 0.3,
      );
    }
  }
  return builder.build(gl);
}

// Falling snow: a recycled point cloud that wraps around the camera.
export class Snowfall {
  constructor(count, seed) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.sizes = new Float32Array(count);
    const rng = makeRng(seed * 31 + 7);
    this.flakes = [];
    for (let i = 0; i < count; i++) {
      this.flakes.push({
        x: pickRange(rng, -90, 90),
        y: pickRange(rng, 0, 45),
        z: pickRange(rng, -90, 90),
        fall: pickRange(rng, 2.2, 5.2),
        sway: pickRange(rng, 0, Math.PI * 2),
      });
      this.sizes[i] = pickRange(rng, 1.6, 3.4);
    }
  }

  update(dt, focusX, focusZ, time) {
    for (let i = 0; i < this.count; i++) {
      const f = this.flakes[i];
      f.y -= f.fall * dt;
      if (f.y < 0) f.y += 45;
      let x = focusX + f.x + Math.sin(time * 0.9 + f.sway) * 1.6;
      let z = focusZ + f.z;
      // Wrap flakes into the box around the camera focus.
      x = focusX + wrapOffset(x - focusX, 90);
      z = focusZ + wrapOffset(z - focusZ, 90);
      this.positions[i * 3] = x;
      this.positions[i * 3 + 1] = f.y;
      this.positions[i * 3 + 2] = z;
    }
  }
}

function wrapOffset(value, half) {
  const span = half * 2;
  let v = value % span;
  if (v > half) v -= span;
  if (v < -half) v += span;
  return v;
}
