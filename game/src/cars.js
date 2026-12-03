// cars.js — low-poly cars assembled from boxes and wedges. Each entrant has
// its own livery colours and one of three silhouettes (spoiler coupe, hatch,
// wedge) so the field reads apart at a glance. Headlight glow is a separate
// translucent cone mesh drawn in front of every car.

import { MeshBuilder } from './glscene.js';

const TYRE = [0.08, 0.08, 0.1];
const GLASS = [0.12, 0.2, 0.32];
const HEADLIGHT = [1, 0.95, 0.75];
const TAILLIGHT = [1, 0.15, 0.2];

export function buildCarMesh(gl, livery, silhouette) {
  const b = new MeshBuilder();
  const body = livery.body;
  const accent = livery.accent;
  // Chassis and nose.
  b.box(0, 0.52, 0, 0.95, 0.34, 2.15, body, 0, 0);
  b.wedge(0, 0.42, 1.55, 0.92, 0.34, 0.1, 0.62, 0, body, 0);
  // Cabin: position and shape vary by silhouette.
  if (silhouette === 0) {
    b.box(0, 1.02, -0.25, 0.78, 0.3, 0.95, GLASS, 0.15, 0);
    b.box(0, 0.92, -0.25, 0.84, 0.1, 1.0, accent, 0, 0);
  } else if (silhouette === 1) {
    b.wedge(0, 0.82, -0.5, 0.8, 0.42, 0.05, 1.05, Math.PI, GLASS, 0.15);
    b.box(0, 0.9, 0.28, 0.82, 0.14, 0.5, body, 0, 0);
  } else {
    b.wedge(0, 0.8, 0.15, 0.8, 0.36, 0.02, 1.15, 0, GLASS, 0.15);
  }
  // Racing stripe and side skirts in the accent colour.
  b.box(0, 0.88, 0.3, 0.3, 0.03, 1.7, accent, 0.1, 0);
  b.box(-0.99, 0.3, 0, 0.05, 0.16, 1.9, accent, 0, 0);
  b.box(0.99, 0.3, 0, 0.05, 0.16, 1.9, accent, 0, 0);
  // Spoilers differ per silhouette.
  if (silhouette === 0) {
    b.box(-0.62, 0.95, -2.0, 0.08, 0.3, 0.08, body, 0, 0);
    b.box(0.62, 0.95, -2.0, 0.08, 0.3, 0.08, body, 0, 0);
    b.box(0, 1.14, -2.0, 1.0, 0.07, 0.34, accent, 0.2, 0);
  } else if (silhouette === 1) {
    b.box(0, 1.06, -1.95, 0.85, 0.06, 0.26, accent, 0.2, 0);
  } else {
    b.box(0, 0.98, -2.02, 1.02, 0.16, 0.1, accent, 0.2, 0);
  }
  // Wheels.
  for (const [wx, wz] of [[-0.98, 1.35], [0.98, 1.35], [-0.98, -1.35], [0.98, -1.35]]) {
    b.box(wx, 0.36, wz, 0.2, 0.36, 0.36, TYRE, 0, 0);
    b.box(wx * 1.02, 0.36, wz, 0.21, 0.18, 0.18, accent, 0.1, 0);
  }
  // Lights.
  b.box(-0.55, 0.62, 2.18, 0.28, 0.12, 0.05, HEADLIGHT, 1, 0);
  b.box(0.55, 0.62, 2.18, 0.28, 0.12, 0.05, HEADLIGHT, 1, 0);
  b.box(-0.55, 0.66, -2.18, 0.3, 0.1, 0.05, TAILLIGHT, 1, 0);
  b.box(0.55, 0.66, -2.18, 0.3, 0.1, 0.05, TAILLIGHT, 1, 0);
  return b.build(gl);
}

// One shared translucent cone, drawn twice per car (left and right lamp).
export function buildHeadlightConeMesh(gl) {
  const b = new MeshBuilder();
  const color = [1, 0.92, 0.6];
  const apex = [0, 0, 0];
  const segments = 8;
  const radius = 1.5;
  const length = 7.5;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const p0 = [Math.cos(a0) * radius, Math.sin(a0) * radius - 0.6, length];
    const p1 = [Math.cos(a1) * radius, Math.sin(a1) * radius - 0.6, length];
    const ia = b.addVertex(apex[0], apex[1], apex[2], 0, 0, 1, color, 0.9);
    const ib = b.addVertex(p0[0], p0[1], p0[2], 0, 0, 1, color, 0.15);
    const ic = b.addVertex(p1[0], p1[1], p1[2], 0, 0, 1, color, 0.15);
    b.addTriangle(ia, ib, ic);
  }
  return b.build(gl);
}
