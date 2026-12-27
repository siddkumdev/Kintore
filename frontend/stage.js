// The 3D stage: loads the figure, lights the muscles and plays exercises.
import * as THREE from "three";
import { Rig, STAND, mix, pose } from "./rig.js";
import { buildProps } from "./props.js";
import { GLSL, ground, ink } from "./ink.js";
import { Carry } from "./carry.js";

const VERT = /* glsl */ `
uniform sampler2D bones, parts;
uniform vec3 lo, size;
uniform vec2 texel;
in float part;
in vec4 joint, weight;
in vec2 fibre;
in float crease;
in vec2 inner;
out vec3 vView, vNormal, vRest;
out vec2 vFibre;
flat out vec4 vState;
flat out vec2 vDrawn;
flat out float vPart;
out float vHigh, vCrease;
out vec2 vInner;
vec3 spin(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
void main() {
  // Dual quaternions: skin between two bones swings along an arc. Averaging matrices would cut the corner and crush the shoulder.
  vec4 r = vec4(0.), d = vec4(0.);
  for (int i = 0; i < 4; i++) {
    r += texelFetch(bones, ivec2(int(joint[i]), 0), 0) * weight[i];
    d += texelFetch(bones, ivec2(int(joint[i]), 1), 0) * weight[i];
  }
  float len = length(r);
  r /= len;
  d /= len;
  vec3 move = 2. * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz));
  vState = texelFetch(parts, ivec2(int(part), 0), 0);
  vDrawn = texelFetch(parts, ivec2(int(part), 1), 0).xy;
  vPart = part;
  vFibre = fibre;
  vCrease = crease;
  vInner = inner;
  vRest = lo + position * size;
  // A shortened muscle gets thicker in the middle, a stretched one gets thinner
  vec3 p = vRest + normal * sin(3.14159 * clamp(fibre.y, 0., 1.)) * vState.z * inner.x;
  vec4 world = modelMatrix * vec4(spin(r, p) + move, 1.), view = viewMatrix * world;
  vHigh = world.y;
  vView = view.xyz;
  vNormal = mat3(viewMatrix) * mat3(modelMatrix) * spin(r, normal);
  gl_Position = projectionMatrix * view;
#ifdef OUTLINE
  // The back of the figure, a little bigger than the front, shows around it as a line. It's thicker on the side away from the light.
  vec2 out2 = normalize(vNormal.xy + 1e-6);
  gl_Position.xy += out2 * (1.6 + 1.6 * max(dot(out2, vec2(.6, -.8)), 0.)) * texel * gl_Position.w;
#endif
}`;

// When the figure draws itself, every line grows along its muscle. x: is the line here yet? y: the white behind it, which black pages need?
const GROW = /* glsl */ `
vec2 grown(bool muscle, float along, vec2 at, float size, float part, float high) {
  float late = .45 * hash(vec2(lineAt(at.x, size, 6.), part)) + .25 * hash(vec2(part, 9.)), k = born * 2.2 - late - (muscle ? along : 1. - clamp(high / 1.8, 0., 1.));
  return step(vec2(0., .35), vec2(k));
}`;

const FRAG = /* glsl */ `
${GLSL}
${GROW}
uniform float reveal;
in float vHigh, vCrease;
in vec2 vInner, vFibre;
in vec3 vView, vNormal, vRest;
flat in vec4 vState;
flat in vec2 vDrawn;
flat in float vPart;
void main() {
  if (vHigh > reveal) discard;
  bool muscle = vState.w >= 0., hair = vState.w < -1.5;
  vec3 n = normalize(vNormal);
  float size = px * -vView.z, along = clamp(vFibre.y, 0., 1.), tight = vState.y;
  float tendon = muscle ? smoothstep(.16, .02, along) + smoothstep(.84, .98, along) : 0.;
  // The colour fades out at the edge of a muscle group, so the edge looks smooth
  float lit = muscle ? max(vState.x, vState.w) * smoothstep(0., .9, vInner.y) : 0.;
  // Lines run along the fibres. Bone and skin get rings around them instead.
  vec2 at = muscle || hair ? vec2(vFibre.x * .16, along * vDrawn.y) : vec2(vRest.y, vRest.x + vRest.z);
  // Bundles of fibres about 12 mm wide
  float bundle = muscle ? sin(at.x * 520. + sin(at.y * 14. + vPart * 1.7) * .8 + vPart) : 0.;
  float light = .5 + .5 * dot(n, normalize(vec3(-.55, .55, .62)));
  light = smoothstep(.20, 1.02, light) + .18 * max(dot(n, normalize(vec3(.95, -.25, .1))), 0.);
  light += bundle * .07 * (1. - tendon) + tendon * .16;
  float cave = max(vCrease, 0.), ridge = max(-vCrease, 0.);
  float dark = clamp(1. - light + cave * .9 - ridge * .3, 0., 1.);
  // Light runs along the fibres while a muscle pulls
  dark -= .30 * smoothstep(.80, 1., sin(at.y * 45. - time * 5.)) * vState.x * tight * (1. - tendon);
  // Training inks a muscle in from the top down. The rest is still a light sketch, and every line ends somewhere else.
  float done = max(muscle ? step(along, vDrawn.x * 1.2 - .2 * hash(vec2(lineAt(at.x, size, 6.), 3.))) : vDrawn.x, lit);
  float main1 = engrave(at.x, at.y, size, 6., pow(dark, .72) * mix(.5, .92, done));
  float cross2 = engrave(at.x * .62 + at.y * .78, at.x, size, 7., smoothstep(mix(.85, .5, done), 1.05, dark) * .85);
  float solid = smoothstep(.42, .62, cave) * mix(.55, 1., done);
  float cover = 1. - (1. - main1) * (1. - cross2) * (1. - solid);
  // Hair is ink with light on its strands, and they start at different places. Where the two sides meet at the back it stays dark.
  if (hair) cover = at.x > .152 ? 1. : vInner.y < .8 * hash(vec2(lineAt(at.x, size, 5.), 2.)) ? 0. : 1. - engrave(at.x, at.y, size, 5., .12 + .5 * light * light);
  vec3 fill = mix(mix(cPaper, vec3(1.), .7), mix(cNeon, cPeak, smoothstep(.15, .95, tight)), lit);
  if (born < 1.) {
    vec2 there = grown(muscle || hair, along, at, size, vPart, vRest.y);
    cover *= there.x;
    if (there.y < .5) { color = under() ? shown(mix(cInk, cPaper, cover), 1.) : shown(mix(cPaper, cInk, cover), 1.); return; }
  }
  color = shown(mix(fill, cInk, cover), 1.);
}`;

const OUTLINE = /* glsl */ `
${GLSL}
${GROW}
uniform float reveal;
in float vHigh;
in vec2 vFibre;
in vec3 vView, vRest;
flat in vec4 vState;
flat in vec2 vDrawn;
flat in float vPart;
void main() {
  if (vHigh > reveal) discard;
  vec2 there = vec2(1.);
  if (born < 1.) {
    bool muscle = vState.w >= 0.;
    float along = clamp(vFibre.y, 0., 1.);
    there = grown(muscle, along, muscle ? vec2(vFibre.x * .16, along * vDrawn.y) : vec2(vRest.y, vRest.x + vRest.z), px * -vView.z, vPart, vRest.y);
    if (there.x < .5) discard;
  }
  color = shown(there.y < .5 && under() ? cPaper : cInk, 1.);
}`;

// A see-through outline of the figure, brightest at its edges
const GHOST = /* glsl */ `
${GLSL}
uniform float ghost;
in vec3 vView, vNormal;
void main() {
  float rim = pow(1. - max(dot(normalize(vNormal), normalize(-vView)), 0.), 1.6);
  color = shown(under() ? cNeon : cInk, (.08 + .85 * rim) * ghost);
}`;

const PICK = /* glsl */ `
precision highp float;
flat in vec4 vState;
flat in float vPart;
out vec4 color;
void main() { color = vec4((vPart + 1.) / 255., vState.w >= 0. ? 1. : 0., 0., 1.); }`;

// Equipment that hands close around
const HELD = new Set(["barbell", "dumbbells", "kettlebell", "plate", "cable", "band", "towel", "levers", "rail", "wheel", "rope"]);

// How the figure stands when it isn't exercising: on one leg with its palms open, like the figures in old anatomy books
const LEGS = [{ a: [0.10, 0.085, -0.05], pole: [0.2, 0, 1], out: 14 }, { a: [0.20, 0.085, 0.11], pole: [0.4, 0, 1], out: 26 }];
export const FRONT = {
  hip: [-0.02, 0.957, 0], roll: 3, side: -5, twist: 6, head: -3,
  leg: LEGS[1], arm: { u: [0.24, -1, -0.06], f: [0.15, 0, 1], e: 20, thumb: [1, 0, 0.25], curl: 0.35 },
  R: { leg: LEGS[0], arm: { u: [0.26, -1, -0.02], f: [0.22, 0, 1], e: 24, thumb: [1, 0, 0.3], curl: 0.3 } },
};
// One arm up, which spreads the back
export const BACK = {
  hip: [0.02, 0.957, 0], roll: -3, side: 5,
  leg: LEGS[0], arm: { u: [0.8, 0.62, 0.15], f: [-1, 0.7, 0.1], e: 104, thumb: [-1, 0, 0], curl: 0.9 },
  R: { leg: LEGS[1], arm: { u: [0.34, -1, 0.05], f: [0.1, 0, 1], e: 30, thumb: [-0.4, 0, 1], curl: 0.5 } },
};

const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;

const skinOf = (rig) => new THREE.DataTexture(rig.skin, rig.count, 2, THREE.RGBAFormat, THREE.FloatType);

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    // Two dots per pixel even on a plain PC screen, or thin fibres and outlines look rough
    this.renderer.setPixelRatio(2);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
    this.view = { yaw: 20, tilt: 6, dist: 4.6, look: [0, 0.92, 0] };
    this.goal = { ...this.view };
    this.uniforms = { ...ink, bones: { value: null }, parts: { value: null }, lo: { value: new THREE.Vector3() }, size: { value: new THREE.Vector3() }, reveal: { value: 99 } };
    this.props = new THREE.Group();
    // Everything around the figure
    this.around = new THREE.Group().add(this.props, ground());
    this.scene.add(this.around);
    this.clock = 0;
    this.playing = false;
    this.picked = new Map();
    this.beat = [];
    this.draw();
    this.stance = FRONT;
    this.room = 0;
    this.idle = pose(FRONT);
    this.pickTarget = new THREE.WebGLRenderTarget(1, 1);
    this.models = {};
    // Where the picture is, in pixels of the canvas. The camera flies there when a page puts it somewhere else. Null fills the canvas.
    this.to = null;
    this.carry = new Carry(this);
    this.fade = 0;
  }

  // Downloads a body, once. Call it early and the body is there when someone picks it.
  get(sex) {
    return (this.models[sex] ??= (async () => {
      const [info, buf] = await Promise.all([
        fetch(`models/${sex}.json`).then((r) => r.json()), fetch(`models/${sex}.bin`).then((r) => r.arrayBuffer())]);
      const n = info.verts, d = new DataView(buf), g = new THREE.BufferGeometry();
      const pos = new Uint16Array(n * 3), part = new Uint16Array(n), nor = new Int8Array(n * 3), cre = new Int8Array(n), inn = new Uint8Array(n * 2), fib = new Int16Array(n * 2), jo = new Uint8Array(n * 4), we = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) {
        const o = i * 24;
        for (let k = 0; k < 3; k++) { pos[i * 3 + k] = d.getUint16(o + k * 2, true); nor[i * 3 + k] = d.getInt8(o + 8 + k); }
        part[i] = d.getUint8(o + 6);
        inn[i * 2] = (d.getUint8(o + 7) & 15) * 17; inn[i * 2 + 1] = (d.getUint8(o + 7) >> 4) * 17;
        cre[i] = d.getInt8(o + 11);
        fib[i * 2] = d.getInt16(o + 12, true); fib[i * 2 + 1] = d.getInt16(o + 14, true);
        for (let k = 0; k < 4; k++) { jo[i * 4 + k] = d.getUint8(o + 16 + k); we[i * 4 + k] = d.getUint8(o + 20 + k); }
      }
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3, true));
      g.setAttribute("normal", new THREE.BufferAttribute(nor, 3, true));
      g.setAttribute("crease", new THREE.BufferAttribute(cre, 1, true));
      g.setAttribute("inner", new THREE.BufferAttribute(inn, 2, true));
      g.setAttribute("part", new THREE.BufferAttribute(part, 1));
      g.setAttribute("fibre", new THREE.BufferAttribute(fib, 2, true));
      g.setAttribute("joint", new THREE.BufferAttribute(jo, 4));
      g.setAttribute("weight", new THREE.BufferAttribute(we, 4, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, n * 24, info.tris * 3), 1));
      return { info, g, rig: new Rig(info) };
    })().catch((e) => { delete this.models[sex]; throw e; }));
  }

  async load(sex) {
    this.sex = sex;
    const { info, g, rig } = await this.get(sex);
    // Someone may have picked the other body while this one was loading
    if (this.sex !== sex) return;
    this.info = info;
    this.rig = rig;
    // Two rows: what each muscle is doing, then how much of it is drawn and how long it is
    this.state = new Float32Array(info.parts.length * 8);
    this.tex = new THREE.DataTexture(this.state, info.parts.length, 2, THREE.RGBAFormat, THREE.FloatType);
    rig.restLen.forEach((l, i) => { this.state[(info.parts.length + i) * 4 + 1] = l; });
    const u = this.uniforms;
    u.bones.value = skinOf(rig);
    u.parts.value = this.tex;
    u.lo.value.fromArray(info.min);
    u.size.value.fromArray(info.size);
    if (!this.body) {
      const mat = (fragmentShader, extra) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: u, glslVersion: THREE.GLSL3, ...extra });
      this.skin = mat(FRAG);
      this.pickMat = mat(PICK);
      this.body = new THREE.Mesh(g, this.skin);
      this.edge = new THREE.Mesh(g, mat(OUTLINE, { defines: { OUTLINE: 1 }, side: THREE.BackSide }));
      this.body.frustumCulled = this.edge.frustumCulled = false;
      this.scene.add(this.body);
      this.around.add(this.edge);
    }
    this.body.geometry = this.edge.geometry = g;
    if (this.shade) this.scene.remove(this.shade);
    this.shade = null;
    this.setExercise(this.exercise);
  }

  // Null shows the figure standing, for the home screen
  setExercise(ex) {
    this.morph?.stop();
    this.blend();
    this.exercise = ex ?? null;
    this.haunted = false;
    this.pace = null; // seconds per rep, if not the exercise's own
    this.clock = 0;
    this.props.clear();
    this.work = new Float32Array(this.info.parts.length);
    if (!ex) return;
    const curl = ex.props?.some(([kind, { under } = {}]) => HELD.has(kind) && !under) ? 0.9 : STAND.curl;
    this.keys = ex.keys.map((k) => pose({ curl, ...k }));
    this.info.parts.forEach((p, i) => {
      const name = Object.keys(ex.works).find((k) => k === p.group || k === p.name);
      if (name && (!ex.only || !p.side || p.side === ex.only)) this.work[i] = ex.works[name];
    });
    // Try the whole rep once to learn each muscle's shortest and longest point
    const n = this.info.parts.length;
    this.min = new Float32Array(n).fill(9);
    this.max = new Float32Array(n).fill(0);
    for (let k = 0; k <= 24; k++) {
      const l = this.rig.solve(this.at(k / 24)).measure();
      for (let i = 0; i < n; i++) { this.min[i] = Math.min(this.min[i], l[i]); this.max[i] = Math.max(this.max[i], l[i]); }
    }
    this.updateProps = buildProps(this.props, ex, this.rig);
    Object.assign(this.goal, { yaw: 35, tilt: 8, dist: 4.4, look: [0, 0.85, 0] }, ex.view);
  }

  // A ghost beside the figure that does the same exercise a moment behind
  setGhost(on) {
    this.haunted = on;
    if (!on || !this.info) return;
    if (!this.shade) {
      // Everything is shared with the figure except the bones and how visible it is
      const uniforms = { ...this.uniforms, bones: { value: null }, ghost: { value: 0 } };
      const mesh = (extra, order) => {
        const m = new THREE.Mesh(this.body.geometry, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GHOST, uniforms, glslVersion: THREE.GLSL3, transparent: true, premultipliedAlpha: true, ...extra }));
        m.frustumCulled = false;
        m.renderOrder = order;
        return m;
      };
      // The first pass only marks the nearest surface, so the ghost's own insides don't shine through
      this.shade = new THREE.Group().add(mesh({ colorWrite: false }, 1), mesh({ depthWrite: false }, 2));
      this.shadeRig = new Rig(this.info);
      uniforms.bones.value = skinOf(this.shadeRig);
      this.shadeUniforms = uniforms;
      this.scene.add(this.shade);
    }
    const a = this.goal.yaw * Math.PI / 180;
    this.shade.position.set(0.62 * Math.cos(a) - 0.8 * Math.sin(a), 0, -0.62 * Math.sin(a) - 0.8 * Math.cos(a));
  }

  // Pose at a point in the rep, 0 to 1. Lowering is slower than lifting, with short holds.
  at(t) {
    const k = this.keys, ex = this.exercise;
    if (ex.loop) {
      const x = t * k.length, i = Math.floor(x) % k.length;
      return mix(k[i], k[(i + 1) % k.length], ease(x - Math.floor(x)));
    }
    const go = ex.go ?? 0.45, hold = 0.06, back = 1 - go - hold;
    const x = t < go ? ease(t / go) : t < go + hold ? 1 : 1 - ease((t - go - hold) / back);
    const y = x * (k.length - 1), i = Math.min(Math.floor(y), k.length - 2);
    this.phase = t < go ? "go" : t < go + hold ? "hold" : "back";
    return mix(k[i], k[i + 1], y - i);
  }

  // How squeezed the hardest working muscle group is, 0 stretched to 1 squeezed
  tightness() {
    const { parts } = this.info, top = Math.max(...this.work), on = parts.map((_, i) => i).filter((i) => this.work[i] === top);
    const group = parts[on[0]].group, same = on.filter((i) => parts[i].group === group);
    // The muscles that move most say most about the group
    const move = (i) => this.max[i] - this.min[i] + 1e-3, all = same.reduce((s, i) => s + move(i), 0);
    return same.reduce((s, i) => s + this.state[i * 4 + 1] * move(i), 0) / all;
  }

  // How much of each muscle group is inked in, 0 to 1. The ink takes a moment to get there. Groups left out are finished.
  draw(levels = {}, seconds = 0.6) { this.drawn = levels; this.flow = seconds; }

  // Glow per muscle group, 0 to 1. The groups in `beat` pulse instead.
  light(groups, beat = []) { this.picked = new Map(Object.entries(groups)); this.beat = beat; }

  get goalBox() { return this.to ?? { x: 0, y: 0, w: this.canvas.clientWidth, h: this.canvas.clientHeight }; }

  // Narrow phones need the camera further back, and so does a short picture with its lowest `room` pixels covered
  get back() {
    const { w, h } = this.goalBox;
    return Math.max(h / Math.max(h - this.room, 1), ((this.exercise ? 0.84 : 0.72) * h) / w);
  }

  // Stands the figure on the line `floor` pixels from the top, as tall as fits below `top` but between `least` and `most` pixels a metre.
  // Below `least` it stays that size, and the head goes behind whatever is above it. `tall` is what has to fit, in metres.
  place(top, floor, least, most, tall = this.info?.size[1]) {
    if (!this.info) return;
    const { h } = this.goalBox, px = Math.min(Math.max((floor - top) / tall, least), most);
    Object.assign(this.goal, { dist: h / (px * 2 * Math.tan(this.camera.fov * Math.PI / 360) * this.back), look: [0, this.info.min[1] + (floor - h / 2) / px, 0] });
  }

  frame(dt) {
    if (!this.body || !this.canvas.clientWidth) return;
    const ex = this.exercise, r = this.rig, n = this.info.parts.length, { born } = ink, { carry } = this;
    this.uniforms.time.value += dt;
    born.value = Math.min(1, born.value + dt / 1.9);
    // He raises his arms for the word once most of him is drawn
    const lifting = !ex && carry.on && born.value > 0.6;
    if (lifting || carry.word.visible) carry.step(dt);
    let p;
    if (ex) {
      if (this.playing) {
        const before = this.clock;
        this.clock = (this.clock + dt / (this.pace ?? ex.secs ?? 3.6)) % 1;
        if (this.clock < before) this.onRep?.();
      }
      p = this.at(this.clock);
    } else {
      const b = Math.sin(this.uniforms.time.value * 1.7);
      const want = lifting ? carry.pose(dt) : pose(this.stance), name = lifting ? carry.name : this.stance;
      if (name !== this.name) { this.name = name; this.blend(); this.idle = want; }
      this.idle = mix(this.idle, want, Math.min(1, dt * (lifting ? 13 : 6)));
      p = { ...this.idle, spine: (this.idle.spine ?? 0) + b * 0.8 - 1, shrug: b * 1.2 };
      if (lifting) p = carry.bend(p);
    }
    const pulse = 0.74 + 0.14 * Math.sin(this.uniforms.time.value * 2.6);
    const len = r.solve(p).measure(), old = this.moveOver(dt);
    if (carry.word.visible) carry.hang(p, old);
    for (let i = 0; i < n; i++) {
      const part = this.info.parts[i], o = i * 4, bare = { body: -1, hair: -2 }[part.group], muscle = !bare;
      const span = ex ? this.max[i] - this.min[i] : 0;
      // Muscles that hold still (a plank) glow steadily instead
      const tight = ex ? (span > 0.025 ? (this.max[i] - len[i]) / span : 0.6 + 0.15 * Math.sin(this.uniforms.time.value * 3)) : lifting ? carry.tight(i, len[i]) : 0;
      this.state[o] = ex ? this.work[i] : 0;
      this.state[o + 1] = tight;
      this.state[o + 2] = muscle ? THREE.MathUtils.clamp((1 / Math.sqrt(Math.max(len[i], 0.4)) - 1) * 0.030, -0.006, 0.011) : 0;
      const goal = muscle ? (this.beat.includes(part.group) ? pulse : this.picked.get(part.group) ?? 0) : bare;
      this.state[o + 3] = muscle ? Math.max(0, this.state[o + 3]) + (goal - Math.max(0, this.state[o + 3])) * Math.min(1, dt * 14) : bare;
      const row = (n + i) * 4, left = (this.drawn[part.group] ?? 1) - this.state[row];
      this.state[row] += left * Math.min(1, dt * 3 / this.flow);
    }
    this.tex.needsUpdate = this.uniforms.bones.value.needsUpdate = true;
    this.updateProps?.(r, this.clock);
    if (this.shade) {
      const g = this.shadeUniforms.ghost;
      g.value = ex ? g.value + ((this.haunted ? 1 : 0) - g.value) * Math.min(1, dt * 4) : 0;
      this.shade.visible = g.value > 0.01;
      if (this.shade.visible) {
        this.shadeRig.solve(this.at((this.clock + 0.95) % 1));
        this.shadeUniforms.bones.value.needsUpdate = true;
      }
    }
    this.aim(dt);
    this.morph?.step(dt);
    this.renderer.render(this.scene, this.camera);
  }

  // From here he moves over to whatever pose comes next, instead of jumping
  blend() {
    if (!this.rig || this.still) return;
    this.before = this.rig.skin.slice();
    this.fade = 1;
    this.carry.mark();
  }
  // Returns how much of the old pose is left. Turns can be written in two ways, so the sign has to match first.
  moveOver(dt) {
    if (!this.fade) return 0;
    this.fade = Math.max(0, this.fade - dt / 0.42);
    const { skin: now, count } = this.rig, was = this.before, old = this.fade * this.fade * (3 - 2 * this.fade), half = count * 4;
    if (was.length !== now.length) return 0;
    for (let q = 0; q < half; q += 4) {
      const sign = now[q] * was[q] + now[q + 1] * was[q + 1] + now[q + 2] * was[q + 2] + now[q + 3] * was[q + 3] < 0 ? -1 : 1;
      for (let c = 0; c < 4; c++) for (const j of [q + c, half + q + c]) now[j] += (was[j] * sign - now[j]) * old;
    }
    return old;
  }

  // Puts the figure and its equipment at a point in the rep, 0 to 1, without drawing it
  pretend(t) {
    this.rig.solve(this.at(t));
    this.updateProps(this.rig, t);
    this.uniforms.bones.value.needsUpdate = true;
  }

  // Him as he stands here, in a picture of w by h with the water at `shore` and his feet at `foot`. The next frame draws the page again.
  photo(w, h, { box, top, foot, shore, roll, dark }) {
    const { goal, view, to, still } = this;
    Object.assign(this, { size: [w, h], to: box, goal: { ...goal }, view: { ...view }, still: true });
    this.place(top, foot, 0, 1e4, this.carry.top);
    ink.sea.value.set((h - shore) * 2, 2, 1, shore);
    ink.ends.value.set(-1e6, 1, 1e6, 1);
    ink.voice.value.fill(0);
    ink.night.value = dark;
    ink.roll.value = roll;
    ink.wide.value = w;
    ink.born.value = 1;
    this.frame(1);
    Object.assign(this, { size: null, goal, view, to, still, w: 0 });
    return this.canvas;
  }

  // Jump to the exercise's start pose and final camera angle, without easing
  settle() {
    this.playing = false;
    this.clock = this.fade = 0;
    this.aim(9);
    this.frame(0);
  }

  aim(dt) {
    const k = this.still ? 1 : Math.min(1, dt * 6), v = this.view, g = this.goal;
    for (const q of ["yaw", "tilt", "dist"]) v[q] += (g[q] - v[q]) * k;
    v.look = v.look.map((x, i) => x + (g.look[i] - x) * k);
    const [W, H] = this.size ?? [this.canvas.clientWidth, this.canvas.clientHeight];
    if (W !== this.w || H !== this.h) {
      this.w = W; this.h = H;
      this.renderer.setSize(W, H, false);
      ink.texel.value.set(2, 2).divide(this.renderer.getDrawingBufferSize(new THREE.Vector2()));
      this.box = null;
    }
    const to = { ...this.goalBox, back: this.back, room: this.room }, o = (this.box ??= to);
    for (const q in to) o[q] += (to[q] - o[q]) * k;
    this.settled = Math.abs(to.y - o.y) + Math.abs(to.h - o.h) < 1;
    ink.px.value = Math.tan(this.camera.fov * Math.PI / 360) / o.h * 2 / this.renderer.getPixelRatio();
    // Keep the figure and its equipment in view on narrow phones
    const dist = v.dist * o.back, a = v.yaw * Math.PI / 180, b = v.tilt * Math.PI / 180;
    const y = v.look[1] - (o.room / o.h) * dist * Math.tan(this.camera.fov * Math.PI / 360);
    this.camera.position.set(v.look[0] + dist * Math.sin(a) * Math.cos(b), y + dist * Math.sin(b), v.look[2] + dist * Math.cos(a) * Math.cos(b));
    this.camera.lookAt(v.look[0], y, v.look[2]);
    this.camera.aspect = o.w / o.h;
    this.whole();
  }
  // Shows the picture where it belongs, with the rest of the page around it
  whole() { const { x, y, w, h } = this.box; this.camera.setViewOffset(w, h, -x, -y, this.w, this.h); }

  // Which muscle group is under a finger. Near misses count, because the gaps between muscles are thin.
  pick(x, y) {
    for (const [a, b] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) {
      const group = this.hit(x + a, y + b);
      if (group) return group;
    }
    return null;
  }

  hit(clientX, clientY) {
    if (!this.body || !this.box) return null;
    const page = this.canvas.getBoundingClientRect(), { x, y, w, h } = this.box, { bones } = this.uniforms, now = bones.value;
    this.camera.setViewOffset(w, h, clientX - page.left - x, clientY - page.top - y, 1, 1);
    this.around.visible = false;
    // Muscles move away from the finger during a lift, so touching goes by how he stands in between
    if (this.carry.on && !this.exercise) {
      const key = `${this.sex}${this.carry.how}`;
      if (key !== this.restKey) { this.restKey = key; this.restSkin?.dispose(); this.restSkin = skinOf(this.carry.rest); this.restSkin.needsUpdate = true; }
      bones.value = this.restSkin;
    }
    const px = this.read(1, 1);
    bones.value = now;
    this.around.visible = true;
    this.whole();
    return this.partIn(px, 0)?.group ?? null;
  }

  // Draws which part is where instead of the picture, and reads that back
  read(w, h) {
    const r = this.renderer, px = new Uint8Array(w * h * 4), alpha = r.getClearAlpha();
    this.pickTarget.setSize(w, h);
    this.body.material = this.pickMat;
    r.setRenderTarget(this.pickTarget);
    r.setClearAlpha(0);
    r.clear();
    r.render(this.scene, this.camera);
    r.readRenderTargetPixels(this.pickTarget, 0, 0, w, h, px);
    r.setRenderTarget(null);
    r.setClearAlpha(alpha);
    this.body.material = this.skin;
    return px;
  }
  // The muscle a pixel shows. Blue marks equipment.
  partIn(px, i) { return px[i + 3] && px[i + 1] > 127 && !px[i + 2] ? this.info.parts[px[i] - 1] ?? null : null; }

  // The picture in cells of `cell` pixels: the muscle in each, null for anything else and undefined where it's empty
  map(cell) {
    const w = Math.ceil(this.box.w / cell), h = Math.ceil(this.box.h / cell);
    this.camera.clearViewOffset();
    const hide = this.around.children.filter((o) => o !== this.props && o.visible);
    hide.forEach((o) => (o.visible = false));
    const px = this.read(w, h);
    hide.forEach((o) => (o.visible = true));
    this.whole();
    // The first row is the bottom one
    return { w, h, at: (x, y) => { const i = ((h - 1 - y) * w + x) * 4; return x >= 0 && y >= 0 && x < w && y < h && px[i + 3] ? this.partIn(px, i) : undefined; } };
  }

  // The point of a muscle's skin that is nearest to a place on the screen
  nearest(part, x, y) {
    const { part: own } = this.body.geometry.attributes, index = this.info.parts.indexOf(part);
    let best = null, least = Infinity;
    for (let i = 0; i < own.count; i++) if (own.array[i] === index) {
      const s = this.spot(i), d = Math.hypot(s.x - x, s.y - y);
      if (s.front > 0.1 && d < least) { best = i; least = d; }
    }
    return best;
  }

  // Where a point of the skin is in the picture now, in pixels, and how much it faces the camera. The same sums as in VERT.
  spot(i) {
    const { position: P, normal: N, joint: J, weight: W } = this.body.geometry.attributes, { skin, count } = this.rig, r = new THREE.Vector4(0, 0, 0, 0), d = new THREE.Vector4(0, 0, 0, 0), q = new THREE.Vector4();
    for (let k = 0; k < 4; k++) {
      const j = J.array[i * 4 + k], w = W.array[i * 4 + k];
      r.addScaledVector(q.fromArray(skin, j * 4), w);
      d.addScaledVector(q.fromArray(skin, (count + j) * 4), w);
    }
    const len = r.length(), turn = new THREE.Quaternion(r.x / len, r.y / len, r.z / len, r.w / len), a = new THREE.Vector3(r.x, r.y, r.z).divideScalar(len), b = new THREE.Vector3(d.x, d.y, d.z).divideScalar(len);
    const { lo, size } = this.uniforms, at = new THREE.Vector3().fromBufferAttribute(P, i).multiply(size.value).add(lo.value).applyQuaternion(turn);
    at.add(b.clone().multiplyScalar(turn.w).addScaledVector(a, -d.w / len).add(a.clone().cross(b)).multiplyScalar(2));
    const front = new THREE.Vector3().fromBufferAttribute(N, i).applyQuaternion(turn).dot(this.camera.position.clone().sub(at).normalize());
    at.project(this.camera);
    return { x: (at.x + 1) / 2 * this.w - this.box.x, y: (1 - at.y) / 2 * this.h - this.box.y, front };
  }
}
