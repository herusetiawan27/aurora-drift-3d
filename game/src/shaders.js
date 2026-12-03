// shaders.js — GLSL sources. One lit program for all solid and translucent
// geometry (Lambert-ish diffuse + emissive boost + distance fog), and one
// points program for snow and drift spray.

export const LIT_VERTEX = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute float aEmissive;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uTime;
varying vec3 vColor;
varying vec3 vNormal;
varying float vEmissive;
varying float vDepth;
void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vec4 clip = uViewProj * world;
  gl_Position = clip;
  vColor = aColor;
  vNormal = mat3(uModel) * aNormal;
  vEmissive = aEmissive;
  vDepth = clip.w;
}
`;

export const LIT_FRAGMENT = `
precision mediump float;
uniform vec3 uLightDir;
uniform vec3 uFogColor;
uniform float uAlpha;
uniform float uGlow;
varying vec3 vColor;
varying vec3 vNormal;
varying float vEmissive;
varying float vDepth;
void main() {
  vec3 n = normalize(vNormal);
  float diffuse = max(dot(n, normalize(uLightDir)), 0.0);
  float light = 0.38 + 0.62 * diffuse;
  vec3 lit = vColor * light + vColor * vEmissive * (1.4 + uGlow);
  float fog = smoothstep(60.0, 240.0, vDepth);
  vec3 finalColor = mix(lit, uFogColor, fog * 0.85);
  gl_FragColor = vec4(finalColor, uAlpha);
}
`;

export const POINT_VERTEX = `
attribute vec3 aPosition;
attribute float aSize;
uniform mat4 uViewProj;
varying float vFade;
void main() {
  vec4 clip = uViewProj * vec4(aPosition, 1.0);
  gl_Position = clip;
  gl_PointSize = aSize * (140.0 / max(clip.w, 1.0));
  vFade = smoothstep(220.0, 60.0, clip.w);
}
`;

export const POINT_FRAGMENT = `
precision mediump float;
uniform vec3 uPointColor;
uniform float uPointAlpha;
varying float vFade;
void main() {
  vec2 centred = gl_PointCoord - 0.5;
  float dist = length(centred);
  float disc = smoothstep(0.5, 0.12, dist);
  gl_FragColor = vec4(uPointColor, uPointAlpha * disc * vFade);
}
`;
