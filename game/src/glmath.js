// glmath.js — small hand-written vector and matrix helpers for raw WebGL.
// Matrices are Float32Array(16) in column-major order, like WebGL expects.

export function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const range = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (near + far) * range;
  out[11] = -1;
  out[14] = 2 * near * far * range;
  return out;
}

export function vec3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vec3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vec3Normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function mat4LookAt(eye, target, up) {
  const zAxis = vec3Normalize(vec3Sub(eye, target));
  const xAxis = vec3Normalize(vec3Cross(up, zAxis));
  const yAxis = vec3Cross(zAxis, xAxis);
  const out = mat4Identity();
  out[0] = xAxis[0]; out[1] = yAxis[0]; out[2] = zAxis[0];
  out[4] = xAxis[1]; out[5] = yAxis[1]; out[6] = zAxis[1];
  out[8] = xAxis[2]; out[9] = yAxis[2]; out[10] = zAxis[2];
  out[12] = -(xAxis[0] * eye[0] + xAxis[1] * eye[1] + xAxis[2] * eye[2]);
  out[13] = -(yAxis[0] * eye[0] + yAxis[1] * eye[1] + yAxis[2] * eye[2]);
  out[14] = -(zAxis[0] * eye[0] + zAxis[1] * eye[1] + zAxis[2] * eye[2]);
  return out;
}

// Builds a model matrix from position, yaw (rotation around Y) and scale.
export function mat4Compose(px, py, pz, yaw, sx, sy, sz) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const out = new Float32Array(16);
  out[0] = c * sx; out[1] = 0; out[2] = -s * sx;
  out[4] = 0; out[5] = sy; out[6] = 0;
  out[8] = s * sz; out[9] = 0; out[10] = c * sz;
  out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
  return out;
}

// Full TRS compose with pitch and roll, used by tilted props and spray.
export function mat4ComposeEuler(px, py, pz, yaw, pitch, roll, sx, sy, sz) {
  const base = mat4Compose(px, py, pz, yaw, sx, sy, sz);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const rot = new Float32Array([
    cr, sr, 0, 0,
    -sr * cp, cr * cp, sp, 0,
    sr * sp, -cr * sp, cp, 0,
    0, 0, 0, 1,
  ]);
  return mat4Multiply(base, rot);
}

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Shortest-path angle interpolation, for smooth chase cameras and AI yaw.
export function lerpAngle(a, b, t) {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
