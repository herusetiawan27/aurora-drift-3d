// glscene.js — WebGL context, shader compilation, mesh building and drawing.
// All geometry flows through MeshBuilder into a handful of GPU buffers.

import { LIT_VERTEX, LIT_FRAGMENT, POINT_VERTEX, POINT_FRAGMENT } from './shaders.js';

export function createGlContext(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
  if (!gl) throw new Error('WebGL is not available');
  gl.getExtension('OES_element_index_uint');
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  return gl;
}

export function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('shader compile failed: ' + gl.getShaderInfoLog(shader));
  }
  return shader;
}

export function linkProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error('program link failed: ' + gl.getProgramInfoLog(program));
  }
  return program;
}

// Accumulates coloured triangles. Colour is [r,g,b]; emissive 0..1 makes a
// face glow regardless of the light (lamp heads, tail lights, aurora).
export class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.emissives = [];
    this.indices = [];
  }

  addVertex(x, y, z, nx, ny, nz, color, emissive) {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colors.push(color[0], color[1], color[2]);
    this.emissives.push(emissive || 0);
    return this.positions.length / 3 - 1;
  }

  addTriangle(a, b, c) {
    this.indices.push(a, b, c);
  }

  addQuad(a, b, c, d) {
    this.indices.push(a, b, c, a, c, d);
  }

  // Flat-shaded quad from four corners with an explicit normal.
  quad(p1, p2, p3, p4, normal, color, emissive) {
    const a = this.addVertex(p1[0], p1[1], p1[2], normal[0], normal[1], normal[2], color, emissive);
    const b = this.addVertex(p2[0], p2[1], p2[2], normal[0], normal[1], normal[2], color, emissive);
    const c = this.addVertex(p3[0], p3[1], p3[2], normal[0], normal[1], normal[2], color, emissive);
    const d = this.addVertex(p4[0], p4[1], p4[2], normal[0], normal[1], normal[2], color, emissive);
    this.addQuad(a, b, c, d);
  }

  // Axis-aligned box centred at (cx,cy,cz) with half extents (hx,hy,hz),
  // optionally yawed around Y. Six flat faces.
  box(cx, cy, cz, hx, hy, hz, color, emissive, yaw) {
    const cos = yaw ? Math.cos(yaw) : 1;
    const sin = yaw ? Math.sin(yaw) : 0;
    const corner = (x, y, z) => [cx + x * cos + z * sin, cy + y, cz - x * sin + z * cos];
    const rotN = (x, y, z) => [x * cos + z * sin, y, -x * sin + z * cos];
    const faces = [
      { n: [0, 1, 0], pts: [[-hx, hy, -hz], [hx, hy, -hz], [hx, hy, hz], [-hx, hy, hz]] },
      { n: [0, -1, 0], pts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz], [-hx, -hy, -hz]] },
      { n: [0, 0, 1], pts: [[-hx, -hy, hz], [-hx, hy, hz], [hx, hy, hz], [hx, -hy, hz]] },
      { n: [0, 0, -1], pts: [[hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz], [-hx, -hy, -hz]] },
      { n: [1, 0, 0], pts: [[hx, -hy, hz], [hx, hy, hz], [hx, hy, -hz], [hx, -hy, -hz]] },
      { n: [-1, 0, 0], pts: [[-hx, -hy, -hz], [-hx, hy, -hz], [-hx, hy, hz], [-hx, -hy, hz]] },
    ];
    for (const face of faces) {
      const n = rotN(face.n[0], face.n[1], face.n[2]);
      const p = face.pts.map((pt) => corner(pt[0], pt[1], pt[2]));
      this.quad(p[0], p[1], p[2], p[3], n, color, emissive || 0);
    }
  }

  // Four-sided pyramid: base rectangle at y0, apex at (cx, y1, cz).
  pyramid(cx, y0, cz, halfBase, y1, color, emissive) {
    const corners = [
      [cx - halfBase, y0, cz - halfBase],
      [cx + halfBase, y0, cz - halfBase],
      [cx + halfBase, y0, cz + halfBase],
      [cx - halfBase, y0, cz + halfBase],
    ];
    const apex = [cx, y1, cz];
    for (let i = 0; i < 4; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      const edge1 = [b[0] - a[0], 0, b[2] - a[2]];
      const edge2 = [apex[0] - a[0], apex[1] - a[1], apex[2] - a[2]];
      let n = [
        edge1[1] * edge2[2] - edge1[2] * edge2[1],
        edge1[2] * edge2[0] - edge1[0] * edge2[2],
        edge1[0] * edge2[1] - edge1[1] * edge2[0],
      ];
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      n = [n[0] / len, n[1] / len, n[2] / len];
      const ia = this.addVertex(a[0], a[1], a[2], n[0], n[1], n[2], color, emissive || 0);
      const ib = this.addVertex(b[0], b[1], b[2], n[0], n[1], n[2], color, emissive || 0);
      const ic = this.addVertex(apex[0], apex[1], apex[2], n[0], n[1], n[2], color, emissive || 0);
      this.addTriangle(ia, ib, ic);
    }
  }

  // A sloped wedge (prism): rectangle footprint, low edge at front, high at back.
  wedge(cx, cy, cz, hx, hyLow, hyHigh, hz, yaw, color, emissive) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const pt = (x, y, z) => [cx + x * cos + z * sin, cy + y, cz - x * sin + z * cos];
    const up = [0, 1, 0];
    const f = pt(-hx, hyLow, hz), g = pt(hx, hyLow, hz);
    const h = pt(hx, hyHigh, -hz), i = pt(-hx, hyHigh, -hz);
    const b1 = pt(-hx, 0, hz), b2 = pt(hx, 0, hz), b3 = pt(hx, 0, -hz), b4 = pt(-hx, 0, -hz);
    this.quad(f, g, h, i, up, color, emissive || 0); // sloped top
    this.quad(b1, b4, b3, b2, [0, -1, 0], color, emissive || 0); // bottom
    this.quad(i, h, b3, b4, [0, 0, -1], color, emissive || 0); // back
    this.quad(g, f, b1, b2, [0, 0, 1], color, emissive || 0); // front
    this.quad(f, i, b4, b1, [-1, 0, 0], color, emissive || 0); // left
    this.quad(h, g, b2, b3, [1, 0, 0], color, emissive || 0); // right
  }

  build(gl) {
    return uploadMesh(gl, this);
  }
}

export function uploadMesh(gl, builder) {
  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.positions), gl.STATIC_DRAW);
  const normalBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.normals), gl.STATIC_DRAW);
  const colorBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.colors), gl.STATIC_DRAW);
  const emissiveBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, emissiveBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.emissives), gl.STATIC_DRAW);
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(builder.indices), gl.STATIC_DRAW);
  return {
    positionBuffer, normalBuffer, colorBuffer, emissiveBuffer, indexBuffer,
    indexCount: builder.indices.length,
  };
}

// Owns the two shader programs and dispatches every draw call.
export class Renderer {
  constructor(gl) {
    this.gl = gl;
    this.lit = linkProgram(gl, LIT_VERTEX, LIT_FRAGMENT);
    this.points = linkProgram(gl, POINT_VERTEX, POINT_FRAGMENT);
    this.litAttribs = {
      position: gl.getAttribLocation(this.lit, 'aPosition'),
      normal: gl.getAttribLocation(this.lit, 'aNormal'),
      color: gl.getAttribLocation(this.lit, 'aColor'),
      emissive: gl.getAttribLocation(this.lit, 'aEmissive'),
    };
    this.litUniforms = {
      viewProj: gl.getUniformLocation(this.lit, 'uViewProj'),
      model: gl.getUniformLocation(this.lit, 'uModel'),
      lightDir: gl.getUniformLocation(this.lit, 'uLightDir'),
      fogColor: gl.getUniformLocation(this.lit, 'uFogColor'),
      alpha: gl.getUniformLocation(this.lit, 'uAlpha'),
      glow: gl.getUniformLocation(this.lit, 'uGlow'),
      time: gl.getUniformLocation(this.lit, 'uTime'),
    };
    this.pointAttribs = { position: gl.getAttribLocation(this.points, 'aPosition'), size: gl.getAttribLocation(this.points, 'aSize') };
    this.pointUniforms = {
      viewProj: gl.getUniformLocation(this.points, 'uViewProj'),
      color: gl.getUniformLocation(this.points, 'uPointColor'),
      alpha: gl.getUniformLocation(this.points, 'uPointAlpha'),
    };
    this.drawCalls = 0;
  }

  beginFrame(viewProj, time) {
    const gl = this.gl;
    gl.clearColor(0.03, 0.05, 0.13, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.viewProj = viewProj;
    this.time = time;
    this.drawCalls = 0;
  }

  drawMesh(mesh, model, options) {
    const gl = this.gl;
    const opts = options || {};
    gl.useProgram(this.lit);
    gl.uniformMatrix4fv(this.litUniforms.viewProj, false, this.viewProj);
    gl.uniformMatrix4fv(this.litUniforms.model, false, model);
    gl.uniform3f(this.litUniforms.lightDir, -0.35, 0.85, 0.4);
    gl.uniform3f(this.litUniforms.fogColor, 0.05, 0.08, 0.18);
    gl.uniform1f(this.litUniforms.alpha, opts.alpha === undefined ? 1 : opts.alpha);
    gl.uniform1f(this.litUniforms.glow, opts.glow || 0);
    gl.uniform1f(this.litUniforms.time, this.time);
    gl.depthMask(opts.depthWrite !== false);
    const bind = (buffer, attrib, size) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(attrib);
      gl.vertexAttribPointer(attrib, size, gl.FLOAT, false, 0, 0);
    };
    bind(mesh.positionBuffer, this.litAttribs.position, 3);
    bind(mesh.normalBuffer, this.litAttribs.normal, 3);
    bind(mesh.colorBuffer, this.litAttribs.color, 3);
    bind(mesh.emissiveBuffer, this.litAttribs.emissive, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    gl.depthMask(true);
    this.drawCalls++;
  }

  // positions is a Float32Array of xyz triples, sizes a Float32Array.
  drawPoints(positions, sizes, color, alpha) {
    const gl = this.gl;
    gl.useProgram(this.points);
    gl.uniformMatrix4fv(this.pointUniforms.viewProj, false, this.viewProj);
    gl.uniform3f(this.pointUniforms.color, color[0], color[1], color[2]);
    gl.uniform1f(this.pointUniforms.alpha, alpha);
    gl.depthMask(false);
    if (!this.pointBuffer) {
      this.pointBuffer = gl.createBuffer();
      this.sizeBuffer = gl.createBuffer();
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.pointAttribs.position);
    gl.vertexAttribPointer(this.pointAttribs.position, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sizeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, sizes, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.pointAttribs.size);
    gl.vertexAttribPointer(this.pointAttribs.size, 1, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, positions.length / 3);
    gl.depthMask(true);
    this.drawCalls++;
  }
}
