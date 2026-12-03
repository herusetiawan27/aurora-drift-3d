// track.js — the Aurora ice circuit: a closed loop through control points,
// sampled into a centreline with tangents. Builds the ice ribbon, red/white
// kerbs, barrier walls, the checkered start line and the start gantry, and
// answers "where am I on the track" for physics, AI and lap counting.

import { MeshBuilder } from './glscene.js';
import { TRACK_HALF_WIDTH } from './config.js';

// Control points (x, z): long main straight heading east, a sweeping east
// curve, a tight north hairpin, then west S-curves back to the start.
const CONTROL_POINTS = [
  [-70, 55], [-30, 58], [10, 58], [50, 55], [82, 42], [95, 12],
  [88, -18], [66, -30], [52, -52], [58, -74], [74, -80], [80, -64],
  [70, -48], [40, -38], [8, -44], [-18, -30], [-38, -44], [-58, -28],
  [-76, -38], [-88, -12], [-84, 24], [-78, 44],
];

export class Track {
  constructor() {
    this.samples = sampleClosedSpline(CONTROL_POINTS, 14);
    this.count = this.samples.length;
    this.length = 0;
    for (let i = 0; i < this.count; i++) {
      const a = this.samples[i];
      const b = this.samples[(i + 1) % this.count];
      a.segmentLength = Math.hypot(b.x - a.x, b.z - a.z);
      a.distance = this.length;
      this.length += a.segmentLength;
    }
    // Sector gates sit at quarter points of the lap distance.
    this.sectorDistances = [0, 0.25, 0.5, 0.75].map((f) => f * this.length);
  }

  sampleAt(index) {
    return this.samples[((index % this.count) + this.count) % this.count];
  }

  // Point and heading at a travelled distance along the centreline.
  poseAt(distance) {
    const d = ((distance % this.length) + this.length) % this.length;
    let lo = 0, hi = this.count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.samples[mid].distance <= d) lo = mid; else hi = mid - 1;
    }
    const a = this.samples[lo];
    const b = this.samples[(lo + 1) % this.count];
    const t = a.segmentLength > 0 ? (d - a.distance) / a.segmentLength : 0;
    return {
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      tx: a.tx + (b.tx - a.tx) * t,
      tz: a.tz + (b.tz - a.tz) * t,
      index: lo,
    };
  }

  // Nearest centreline sample to a world point: progress + lateral offset.
  locate(x, z, hintIndex) {
    let best = -1;
    let bestDistSq = Infinity;
    const search = (from, to) => {
      for (let i = from; i < to; i++) {
        const s = this.samples[i];
        const dx = s.x - x, dz = s.z - z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) { bestDistSq = dSq; best = i; }
      }
    };
    if (hintIndex !== undefined) {
      // Local search around the last known sample, wrapping the loop.
      for (let k = -14; k <= 30; k++) {
        const i = this.sampleAt(hintIndex + k) === undefined ? 0 : (hintIndex + k + this.count * 2) % this.count;
        const s = this.samples[i];
        const dx = s.x - x, dz = s.z - z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) { bestDistSq = dSq; best = i; }
      }
      if (bestDistSq > 900) { best = -1; bestDistSq = Infinity; search(0, this.count); }
    } else {
      search(0, this.count);
    }
    const s = this.samples[best];
    // Lateral offset: sign from the cross product with the tangent.
    const relX = x - s.x, relZ = z - s.z;
    const lateral = relX * -s.tz + relZ * s.tx;
    // Progress interpolates towards the next sample by projection.
    const along = relX * s.tx + relZ * s.tz;
    const progress = s.distance + Math.max(-s.segmentLength, Math.min(s.segmentLength, along));
    return { index: best, lateral, progress, distSq: bestDistSq };
  }

  // Curvature ahead, so AI (and the player HUD) can respect the hairpin.
  curvatureAt(index) {
    const a = this.sampleAt(index - 2);
    const b = this.sampleAt(index + 6);
    const dot = a.tx * b.tx + a.tz * b.tz;
    return 1 - dot; // 0 straight, up to ~0.6 in the hairpin
  }
}

function sampleClosedSpline(points, subdivisions) {
  const samples = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < subdivisions; j++) {
      const t = j / subdivisions;
      samples.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        z: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
        tx: 0, tz: 0, distance: 0, segmentLength: 0,
      });
    }
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    const dx = next.x - prev.x, dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    samples[i].tx = dx / len;
    samples[i].tz = dz / len;
  }
  return samples;
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

const ICE = [0.62, 0.78, 0.92];
const ICE_ALT = [0.55, 0.72, 0.88];
const KERB_RED = [0.85, 0.15, 0.2];
const KERB_WHITE = [0.92, 0.94, 0.97];
const WALL = [0.75, 0.82, 0.95];
const WALL_TOP = [0.3, 0.85, 1.0];

// Builds every static track mesh: ice ribbon + kerbs + walls in one buffer,
// ground snow in another, gantry + start line in a third.
export function buildTrackMeshes(gl, track) {
  const ribbon = new MeshBuilder();
  const n = track.count;
  const up = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const a = track.samples[i];
    const b = track.samples[(i + 1) % n];
    // Left edge = centre + normal * halfWidth, normal = (-tz, tx).
    const aLeft = [a.x + -a.tz * TRACK_HALF_WIDTH, 0.02, a.z + a.tx * TRACK_HALF_WIDTH];
    const aRight = [a.x - -a.tz * TRACK_HALF_WIDTH, 0.02, a.z - a.tx * TRACK_HALF_WIDTH];
    const bLeft = [b.x + -b.tz * TRACK_HALF_WIDTH, 0.02, b.z + b.tx * TRACK_HALF_WIDTH];
    const bRight = [b.x - -b.tz * TRACK_HALF_WIDTH, 0.02, b.z - b.tx * TRACK_HALF_WIDTH];
    ribbon.quad(aLeft, bLeft, bRight, aRight, up, i % 2 ? ICE : ICE_ALT, 0);
    // Kerbs just outside both edges, alternating red and white.
    const kerbColor = (i >> 1) % 2 ? KERB_RED : KERB_WHITE;
    const aKL = [a.x + -a.tz * (TRACK_HALF_WIDTH + 1.1), 0.03, a.z + a.tx * (TRACK_HALF_WIDTH + 1.1)];
    const aKR = [a.x - -a.tz * (TRACK_HALF_WIDTH + 1.1), 0.03, a.z - a.tx * (TRACK_HALF_WIDTH + 1.1)];
    const bKL = [b.x + -b.tz * (TRACK_HALF_WIDTH + 1.1), 0.03, b.z + b.tx * (TRACK_HALF_WIDTH + 1.1)];
    const bKR = [b.x - -b.tz * (TRACK_HALF_WIDTH + 1.1), 0.03, b.z - b.tx * (TRACK_HALF_WIDTH + 1.1)];
    ribbon.quad(aKL, bKL, bLeft, aLeft, up, kerbColor, 0);
    ribbon.quad(aRight, bRight, bKR, aKR, up, kerbColor, 0);
    // Barrier walls every sample: low glowing-topped blocks.
    if (i % 2 === 0) {
      const wallDist = TRACK_HALF_WIDTH + 2.4;
      const lx = a.x + -a.tz * wallDist, lz = a.z + a.tx * wallDist;
      const rx = a.x - -a.tz * wallDist, rz = a.z - a.tx * wallDist;
      const yaw = Math.atan2(a.tx, a.tz);
      ribbon.box(lx, 0.55, lz, 1.6, 0.55, 0.35, WALL, 0, yaw);
      ribbon.box(lx, 1.18, lz, 1.6, 0.09, 0.37, WALL_TOP, 0.7, yaw);
      ribbon.box(rx, 0.55, rz, 1.6, 0.55, 0.35, WALL, 0, yaw);
      ribbon.box(rx, 1.18, rz, 1.6, 0.09, 0.37, WALL_TOP, 0.7, yaw);
    }
  }

  const ground = new MeshBuilder();
  ground.quad([-260, -0.05, -260], [260, -0.05, -260], [260, -0.05, 260], [-260, -0.05, 260], up, [0.82, 0.88, 0.98], 0);
  // A darker apron far out so the horizon reads as night tundra.
  ground.quad([-900, -0.4, -900], [900, -0.4, -900], [900, -0.4, 900], [-900, -0.4, 900], up, [0.1, 0.14, 0.26], 0);

  const props = new MeshBuilder();
  buildStartLine(props, track);
  buildGantry(props, track);
  return {
    ribbon: ribbon.build(gl),
    ground: ground.build(gl),
    props: props.build(gl),
  };
}

function buildStartLine(builder, track) {
  const start = track.samples[0];
  const squares = 8;
  const cell = (TRACK_HALF_WIDTH * 2) / squares;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < squares; i++) {
      const lateral = -TRACK_HALF_WIDTH + cell * i + cell / 2;
      const along = (row - 0.5) * 1.1;
      const cx = start.x + start.tx * along + -start.tz * lateral;
      const cz = start.z + start.tz * along + start.tx * lateral;
      const color = (i + row) % 2 ? [0.08, 0.08, 0.1] : [0.95, 0.95, 0.97];
      builder.box(cx, 0.045, cz, cell / 2, 0.012, 0.55, color, 0, Math.atan2(start.tx, start.tz));
    }
  }
}

function buildGantry(builder, track) {
  const start = track.samples[0];
  const yaw = Math.atan2(start.tx, start.tz);
  const postColor = [0.2, 0.24, 0.32];
  for (const side of [-1, 1]) {
    const px = start.x + -start.tz * side * (TRACK_HALF_WIDTH + 1.6);
    const pz = start.z + start.tx * side * (TRACK_HALF_WIDTH + 1.6);
    builder.box(px, 3.4, pz, 0.45, 3.4, 0.45, postColor, 0, yaw);
  }
  builder.box(start.x, 7.1, start.z, TRACK_HALF_WIDTH + 2.2, 0.7, 0.5, [0.12, 0.14, 0.2], 0, yaw);
  builder.box(start.x, 7.1, start.z, TRACK_HALF_WIDTH + 2.2, 0.72, 0.2, [0.2, 0.95, 0.8], 0.9, yaw);
  // Hanging light dots under the beam.
  for (let i = -3; i <= 3; i++) {
    const lx = start.x + -start.tz * i * 3.4;
    const lz = start.z + start.tx * i * 3.4;
    builder.box(lx, 6.6, lz, 0.35, 0.18, 0.35, [1, 0.95, 0.8], 1, yaw);
  }
}
