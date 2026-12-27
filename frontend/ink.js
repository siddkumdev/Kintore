// How the 3D things are drawn: ink lines on paper, like an engraving in an old anatomy book.
// Equipment turns into white lines on black in the dark and under water. The figure stays white, so it stands out everywhere.
import * as THREE from "three";

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3(n >> 16, (n >> 8) & 255, n & 255).divideScalar(255); };
// Shared by every material, so one change reaches them all. px: metres a pixel covers, one metre from the camera. texel: a pixel in clip space.
// rise: how much of the equipment is there yet, in metres from the floor.
// born: how much of the figure is drawn when it draws itself, 0 to 1. night: everything is under water, or it's dark mode.
// sea: height of the water in dots, dots per CSS pixel, how high the waves are (1 is calm) and how far down the page the surface is. roll: how long the waves have moved
// voice: how high the coach's voice pushes the surface up in eight places, in CSS pixels, and wide: how wide the page is.
// ends: where the picture has faded out below and how many dots that takes, then the same above
export const ink = {
  cPaper: { value: rgb("#f1f5ee") }, cInk: { value: rgb("#0b0d0b") }, cNeon: { value: rgb("#b4ff2b") }, cPeak: { value: rgb("#ff6a2b") },
  time: { value: 0 }, rise: { value: 99 }, px: { value: 0.001 }, texel: { value: new THREE.Vector2() }, born: { value: 1 }, night: { value: false },
  sea: { value: new THREE.Vector4(-1e6, 2, 1, 0) }, roll: { value: 0 }, voice: { value: new Float32Array(8) }, wide: { value: 390 }, ends: { value: new THREE.Vector4(-1e6, 1, 1e6, 1) },
};

export const GLSL = /* glsl */ `
precision highp float;
uniform vec3 cPaper, cInk, cNeon, cPeak;
uniform vec4 sea, ends;
uniform float time, px, roll, wide, born, voice[8];
uniform bool night;
out vec4 color;
// The same waves as in sea.js
bool under() {
  if (night) return true;
  float x = gl_FragCoord.x / sea.y, up = 0.;
  for (int i = 0; i < 8; i++) { float d = (x / wide - (float(i) + .5) / 8.) * 9.; up += voice[i] * exp(-d * d); }
  return gl_FragCoord.y < sea.x + sea.y * up - sea.y * sea.z * (12. * sin(x * .013 + roll * .55 + sea.w * .006) + 6. * sin(x * .029 - roll * .4 + sea.w * .017) + 2.5 * sin(x * .071 + roll * .9));
}
// The colour as the page needs it: it fades out where the words are
vec4 shown(vec3 c, float a) {
  a *= smoothstep(0., 1., (gl_FragCoord.y - ends.x) / ends.y) * smoothstep(0., 1., (ends.z - gl_FragCoord.y) / ends.w);
  return vec4(c * a, a);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float waver(float y, float id) { float i = floor(y), f = y - i; return mix(hash(vec2(i, id)), hash(vec2(i + 1., id)), f * f * (3. - 2. * f)); }
// Which line a place belongs to
float lineAt(float x, float size, float gap) { return floor(x * exp2(floor(log2(1. / (gap * size)))) * 2. + .5); }
// How much of a pixel engraved lines cover. x: metres across the lines, y: metres along them, size: metres a pixel covers,
// gap: pixels between lines, dark: how much of the paper they should cover. Coming closer, new lines grow in between the old ones.
float engrave(float x, float y, float size, float gap, float dark) {
  float want = 1. / (gap * size), k = exp2(floor(log2(want))), grow = want / k - 1.;
  float v = x * k * 2., id = lineAt(x, size, gap), blur = max(length(vec2(dFdx(x), dFdy(x))), 1e-7);
  // No line drawn by hand is the same width all along
  float wide = dark / (2. * k * (1. + grow)) * mix(1., grow, mod(id, 2.)) * (.72 + .56 * waver(y * 70., id));
  float line = clamp((wide - abs(v - id) / (2. * k)) / blur + .5, 0., 1.) * smoothstep(.0, .35, wide / blur);
  return mix(line, min(dark, 1.), smoothstep(.35, .9, blur * 2. * k));
}`;

const SOLID = /* glsl */ `
uniform vec2 texel;
in vec3 corner;
out vec3 vAt, vNormal, vView;
out float vHigh;
void main() {
  // Metres along the shape itself, so the lines stick to it when it moves or stretches
  vAt = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vec4 view = modelViewMatrix * vec4(position, 1.);
  vView = view.xyz;
  vHigh = (modelMatrix * vec4(position, 1.)).y;
  vNormal = normalMatrix * normal;
  gl_Position = projectionMatrix * view;
#ifdef OUTLINE
  gl_Position.xy += normalize((normalMatrix * corner).xy + 1e-6) * 2. * texel * gl_Position.w;
#endif
#ifdef WIRE
  gl_Position.xy += vec2(gl_InstanceID & 1, gl_InstanceID >> 1) * texel * gl_Position.w;
#endif
}`;
const material = (fragmentShader, extra, uniforms) => new THREE.ShaderMaterial({ vertexShader: SOLID, fragmentShader: `${GLSL}\nuniform float rise;\nin float vHigh;\n${fragmentShader}`, uniforms: { ...ink, ...uniforms }, glslVersion: THREE.GLSL3, ...extra });
const PLAIN = "void main() { if (vHigh > rise) discard; color = shown(under() ? cPaper : cInk, 1.); }";

// What equipment is made of. shade: 0 is bare steel, 1 is black iron
export const solid = (shade) => material(/* glsl */ `
uniform float shade;
in vec3 vAt, vNormal, vView;
void main() {
  if (vHigh > rise) discard;
  bool wet = under();
  float light = .5 + .5 * dot(normalize(vNormal), normalize(vec3(-.55, .55, .62)));
  float dark = wet ? smoothstep(.25, 1., light) * .5 * (1. - shade * .75) : pow(clamp(1. - smoothstep(.1, .95, light) + shade * .8, 0., 1.), .8) * .9;
  // Flat sides are often seen at a slant, so the lines are spaced by how they look instead of by distance
  float x = dot(vAt, vec3(.58, .58, .57)), size = length(vec2(dFdx(x), dFdy(x)));
  float cover = engrave(x, dot(vAt, vec3(.7, -.7, 0.)), clamp(size, .3 * px * -vView.z, 6. * px * -vView.z), 5.5, dark);
  color = shown(mix(wet ? cInk : mix(cPaper, vec3(1.), .7), wet ? cPaper : cInk, cover), 1.);
}`, {}, { shade: { value: shade } });

// Adds the black line around a shape. Corners need one shared direction, or the line would break open there.
const EDGE = material(PLAIN, { defines: { OUTLINE: 1 }, side: THREE.BackSide });
export function outlined(mesh) {
  const g = mesh.geometry, { position: p, normal: n } = g.attributes, at = new Map(), out = new Float32Array(p.count * 3);
  const key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(4)).join();
  for (let i = 0; i < p.count; i++) at.set(key(i), (at.get(key(i)) ?? new THREE.Vector3()).add(new THREE.Vector3().fromBufferAttribute(n, i)));
  for (let i = 0; i < p.count; i++) at.get(key(i)).toArray(out, i * 3);
  g.setAttribute("corner", new THREE.BufferAttribute(out, 3));
  return mesh.add(new THREE.Mesh(g, EDGE));
}

// Browsers draw lines one pixel wide, so this draws four next to each other
export function wire(points) {
  const g = new THREE.InstancedBufferGeometry();
  g.instanceCount = 4;
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points * 3), 3));
  const line = new THREE.Line(g, material(PLAIN, { defines: { WIRE: 1 } }));
  line.frustumCulled = false;
  return line;
}

// The shadow under the figure: level lines that thin out towards the edge
export function ground() {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48).rotateX(-Math.PI / 2), material(/* glsl */ `
in vec3 vAt;
void main() {
  vec2 ahead = normalize(vec2(viewMatrix[0][2], viewMatrix[2][2])), at = vec2(dot(vAt.xz, vec2(ahead.y, -ahead.x)), dot(vAt.xz, ahead));
  float far = length((at - vec2(.12, -.1)) / vec2(.86, .7));
  color = shown(under() ? cPaper : cInk, engrave(at.y, at.x, fwidth(at.y), 6., .62 * pow(max(1. - far, 0.), 1.2)) * smoothstep(.6, 1., born));
}`, { transparent: true, premultipliedAlpha: true, depthWrite: false }));
  disc.renderOrder = -1;
  return disc;
}
