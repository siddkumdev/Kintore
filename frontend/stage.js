// The 3D stage: loads the figure, lights the muscles and plays exercises.
import * as THREE from "three";
import { Rig, mix, pose } from "./rig.js";
import { buildProps } from "./props.js";

const VERT = /* glsl */ `
uniform sampler2D bones, parts;
uniform vec3 lo, size;
in float part;
in vec4 joint, weight;
in vec2 fibre;
in float crease;
in vec2 inner;
out vec3 vView, vNormal;
out vec2 vFibre;
flat out vec4 vState;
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
  vPart = part;
  vFibre = fibre;
  vCrease = crease;
  vInner = inner;
  // A shortened muscle gets thicker in the middle, a stretched one gets thinner
  vec3 p = lo + position * size + normal * sin(3.14159 * clamp(fibre.y, 0., 1.)) * vState.z * inner.x;
  vec4 world = modelMatrix * vec4(spin(r, p) + move, 1.), view = viewMatrix * world;
  vHigh = world.y;
  vView = view.xyz;
  vNormal = mat3(viewMatrix) * mat3(modelMatrix) * spin(r, normal);
  gl_Position = projectionMatrix * view;
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 cBody, cMuscle, cNeon, cPeak, cRim;
uniform float time, reveal, drama;
in float vHigh, vCrease;
in vec2 vInner;
in vec3 vView, vNormal;
in vec2 vFibre;
flat in vec4 vState;
flat in float vPart;
out vec4 color;
// How steep the fibres are across the muscle: bundles about 12 mm wide that wander a little, with fine strands on top.
// Each kind fades out before it gets too small for the screen.
float strands(vec2 f, float px) {
  float wide = f.x * 520. + sin(f.y * 4. + vPart * 1.7) * .8 + sin(f.x * 170. + vPart) * .9;
  float slope = cos(wide) * .17 * smoothstep(.006, .003, px) + cos(wide * 2.3 + f.y * 4.) * .10 * smoothstep(.0028, .0014, px);
  return slope + (cos(f.x * 1350. + sin(f.y * 9. + vPart) * 1.2) * .10 + cos(f.x * 3100. + f.y * 5.) * .07) * smoothstep(.0011, .0003, px);
}
void main() {
  if (vHigh > reveal) discard;
  bool muscle = vState.w >= 0.;
  vec3 n = normalize(vNormal), v = normalize(-vView);
  float glow = muscle ? vState.x : 0., tight = vState.y, pick = max(vState.w, 0.);
  float along = clamp(vFibre.y, 0., 1.);
  float tendon = smoothstep(.20, .03, along) + smoothstep(.80, .97, along);
  if (muscle) {
    vec2 f = vec2(vFibre.x * .16, along);
    vec3 dx = dFdx(vView), dy = dFdy(vView), r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1);
    vec3 across = sign(det) * (dFdx(f.x) * r1 + dFdy(f.x) * r2);
    n = normalize(n - normalize(across + 1e-12) * strands(f, fwidth(f.x)) * vInner.x * (1. - tendon * .6) * (1. + .5 * glow * tight));
  }
  vec3 hot = mix(cNeon, cPeak, smoothstep(.15, .95, tight));
  vec3 base = (muscle ? mix(cMuscle, cMuscle * 1.5 + .07, tendon * .55) : cBody) * (1. - .35 * drama);
  // The colour fades out at the edge of a muscle group, so the edge looks smooth
  float inside = smoothstep(0., .9, vInner.y), lit = max(glow, pick) * inside;
  base = mix(cBody * (1. - .35 * drama), base, inside);
  base = mix(base, mix(hot, cNeon, step(glow, .01)), lit * (1. - tendon * .35));
  vec3 key = normalize(vec3(-.45, .75, .65)), fill = normalize(vec3(.8, .1, .35));
  float d = max(dot(n, key), 0.), e = max(dot(n, fill), 0.);
  float spec = pow(max(dot(n, normalize(key + v)), 0.), 42.) * .22;
  float rim = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 edge = rim * vec3(.20, .25, .21);
  // On the home screen the front light dims and two lights behind the figure draw its outline
  if (drama > 0.) {
    float right = max(dot(n, normalize(vec3(.95, .25, -.15))), 0.), left = max(dot(n, normalize(vec3(-.95, .35, -.15))), 0.);
    edge = mix(edge, pow(1. - max(dot(n, v), 0.), 2.) * (right * cRim * 1.5 + left * vec3(.80, .92, .86) * 1.1), drama);
  }
  vec3 c = base * (mix(.26, .13, drama) + mix(1., .62, drama) * d + .34 * e + .12 * max(n.y, 0.)) + spec * mix(vec3(1.), base, .4) + mix(edge, rim * hot * .55, lit);
  // Creases between muscles are dark, ridges catch a little more light
  c *= clamp(1. - 1.15 * vCrease, .12, 1.12);
  c += base * lit * .08 * (1. - drama) * clamp(1. - vCrease, .3, 1.);
  // Light runs along the fibres while a muscle pulls
  float run = smoothstep(.86, 1., sin(along * 15. - time * 5.)) * glow * tight * (1. - tendon);
  c += mix(cPeak, vec3(1.), .45) * run * .30;
  c += cNeon * smoothstep(.07, 0., reveal - vHigh);
  color = vec4(c, 1.);
}`;

// A see-through outline of the figure, brightest at its edges
const GHOST = /* glsl */ `
precision highp float;
uniform vec3 cNeon;
uniform float ghost;
in vec3 vView, vNormal;
out vec4 color;
void main() {
  float rim = pow(1. - max(dot(normalize(vNormal), normalize(-vView)), 0.), 1.6);
  color = vec4(cNeon, (.08 + .85 * rim) * ghost);
}`;

const PICK = /* glsl */ `
precision highp float;
flat in vec4 vState;
flat in float vPart;
out vec4 color;
void main() { color = vec4((vPart + 1.) / 255., vState.w >= 0. ? 1. : 0., 0., 1.); }`;

// How the figure stands when it isn't exercising
const IDLE = { arm: { u: [0.42, -1, 0.0], f: [0, 0, 1], e: 16, thumb: [0.1, 0, 1] } };

const hex = (h) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3(n >> 16, (n >> 8) & 255, n & 255).divideScalar(255); };
const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;

const skinOf = (rig) => new THREE.DataTexture(rig.skin, rig.count, 2, THREE.RGBAFormat, THREE.FloatType);

export class Stage {
  constructor(canvas, colors) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    // Two dots per pixel even on a plain PC screen, or thin fibres and outlines look rough
    this.renderer.setPixelRatio(2);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
    this.scene.add(new THREE.HemisphereLight(0xdfeadf, 0x0b0d0b, 1.3));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-2, 4, 3);
    this.scene.add(sun);
    this.view = { yaw: 20, tilt: 6, dist: 4.6, look: [0, 0.92, 0] };
    this.goal = { ...this.view };
    this.uniforms = {
      bones: { value: null }, parts: { value: null }, lo: { value: new THREE.Vector3() }, size: { value: new THREE.Vector3() }, time: { value: 0 }, reveal: { value: 99 }, drama: { value: 0 }, cRim: { value: hex(colors.neon) },
      cBody: { value: hex(colors.body) }, cMuscle: { value: hex(colors.muscle) }, cNeon: { value: hex(colors.neon) }, cPeak: { value: hex(colors.peak) },
    };
    this.props = new THREE.Group();
    this.scene.add(this.props);
    this.clock = 0;
    this.playing = false;
    this.picked = new Map();
    this.beat = [];
    this.idle = pose(IDLE);
    this.hero = null;
    this.pickTarget = new THREE.WebGLRenderTarget(1, 1);
    this.models = {};
  }

  async load(sex) {
    this.sex = sex;
    if (!this.models[sex]) {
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
      this.models[sex] = { info, g, rig: new Rig(info) };
    }
    // Someone may have picked the other body while this one was loading
    if (this.sex !== sex) return;
    const { info, g, rig } = this.models[sex];
    this.info = info;
    this.rig = rig;
    this.state = new Float32Array(info.parts.length * 4);
    this.tex = new THREE.DataTexture(this.state, info.parts.length, 1, THREE.RGBAFormat, THREE.FloatType);
    const u = this.uniforms;
    u.bones.value = skinOf(rig);
    u.parts.value = this.tex;
    u.lo.value.fromArray(info.min);
    u.size.value.fromArray(info.size);
    if (!this.body) {
      const mat = (fragmentShader) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: u, glslVersion: THREE.GLSL3 });
      this.skin = mat(FRAG);
      this.pickMat = mat(PICK);
      this.body = new THREE.Mesh(g, this.skin);
      this.body.frustumCulled = false;
      this.scene.add(this.body);
    }
    this.body.geometry = g;
    if (this.shade) this.scene.remove(this.shade);
    this.shade = null;
    this.setExercise(this.exercise);
  }

  // Null shows the figure standing, for the home screen
  setExercise(ex) {
    this.morph?.stop();
    this.exercise = ex ?? null;
    this.haunted = false;
    this.pace = null; // seconds per rep, if not the exercise's own
    this.clock = 0;
    this.props.clear();
    this.work = new Float32Array(this.info.parts.length);
    if (!ex) return;
    this.keys = ex.keys.map((k) => pose(k));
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
        const m = new THREE.Mesh(this.body.geometry, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GHOST, uniforms, glslVersion: THREE.GLSL3, transparent: true, ...extra }));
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

  // The hardest working muscle group and how squeezed it is, 0 stretched to 1 squeezed
  main() {
    const { parts } = this.info, top = Math.max(...this.work), on = parts.map((_, i) => i).filter((i) => this.work[i] === top);
    const group = parts[on[0]].group, same = on.filter((i) => parts[i].group === group);
    // The muscles that move most say most about the group
    const move = (i) => this.max[i] - this.min[i] + 1e-3, all = same.reduce((s, i) => s + move(i), 0);
    return [group, same.reduce((s, i) => s + this.state[i * 4 + 1] * move(i), 0) / all];
  }

  // Glow per muscle group, 0 to 1. The groups in `beat` pulse instead.
  light(groups, beat = []) { this.picked = new Map(Object.entries(groups)); this.beat = beat; }

  // Dramatic light with a coloured edge, and a pose to stand in: { rim, pose }. Null for the plain look.
  setHero(hero) {
    this.hero = hero;
    if (hero) this.uniforms.cRim.value = hex(hero.rim);
  }

  // Narrow phones need the camera further back
  get back() { return Math.max(1, ((this.exercise ? 0.84 : 0.72) * this.canvas.clientHeight) / this.canvas.clientWidth); }

  // Stands the figure between `top` and `bottom` pixels, showing `metres` of it from the head down.
  // On short screens it stays big instead: the legs slip behind the buttons, or the head behind the headline if `low` is set.
  place(top, bottom, metres, low) {
    if (!this.info) return;
    const { clientWidth: w, clientHeight: h } = this.canvas, px = Math.min(Math.max((bottom - top) / metres, w / 1.75), w / 1.3);
    const head = low ? Math.min(top, bottom - metres * px) : top;
    const high = 2 * Math.tan(this.camera.fov * Math.PI / 360);
    Object.assign(this.goal, { dist: h / (px * high * this.back), look: [0, this.info.min[1] + this.info.size[1] - (h / 2 - head) / px, 0] });
  }

  frame(dt) {
    if (!this.body || !this.canvas.clientWidth) return;
    const ex = this.exercise, r = this.rig, n = this.info.parts.length;
    this.uniforms.time.value += dt;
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
      this.idle = mix(this.idle, pose(this.hero?.pose ?? IDLE), Math.min(1, dt * 6));
      p = { ...this.idle, spine: b * 0.8 - 1, shrug: b * 1.2 };
    }
    const { drama, time } = this.uniforms, pulse = 0.74 + 0.14 * Math.sin(time.value * 2.6);
    drama.value += ((this.hero ? 1 : 0) - drama.value) * Math.min(1, dt * 5);
    const len = r.solve(p).measure();
    for (let i = 0; i < n; i++) {
      const part = this.info.parts[i], o = i * 4, muscle = part.group !== "body";
      const span = ex ? this.max[i] - this.min[i] : 0;
      // Muscles that hold still (a plank) glow steadily instead
      const tight = ex ? (span > 0.025 ? (this.max[i] - len[i]) / span : 0.6 + 0.15 * Math.sin(this.uniforms.time.value * 3)) : 0;
      this.state[o] = ex ? this.work[i] : 0;
      this.state[o + 1] = tight;
      this.state[o + 2] = muscle ? THREE.MathUtils.clamp((1 / Math.sqrt(Math.max(len[i], 0.4)) - 1) * 0.030, -0.006, 0.011) : 0;
      const goal = muscle ? (this.beat.includes(part.group) ? pulse : this.picked.get(part.group) ?? 0) : -1;
      this.state[o + 3] = muscle ? Math.max(0, this.state[o + 3]) + (goal - Math.max(0, this.state[o + 3])) * Math.min(1, dt * 14) : -1;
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

  // Jump to the exercise's start pose and final camera angle, without easing
  settle() {
    this.playing = false;
    this.clock = 0;
    this.aim(9);
    this.frame(0);
  }

  aim(dt) {
    const k = Math.min(1, dt * 6), v = this.view, g = this.goal;
    for (const q of ["yaw", "tilt", "dist"]) v[q] += (g[q] - v[q]) * k;
    v.look = v.look.map((x, i) => x + (g.look[i] - x) * k);
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (w !== this.w || h !== this.h) {
      this.w = w; this.h = h;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
    }
    // Keep the figure and its equipment in view on narrow phones
    const dist = v.dist * this.back, a = v.yaw * Math.PI / 180, b = v.tilt * Math.PI / 180;
    this.camera.position.set(v.look[0] + dist * Math.sin(a) * Math.cos(b), v.look[1] + dist * Math.sin(b), v.look[2] + dist * Math.cos(a) * Math.cos(b));
    this.camera.lookAt(v.look[0], v.look[1], v.look[2]);
    this.camera.updateProjectionMatrix();
  }

  // Which muscle group is under a finger. Near misses count, because the gaps between muscles are thin.
  pick(x, y) {
    for (const [a, b] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) {
      const group = this.hit(x + a, y + b);
      if (group) return group;
    }
    return null;
  }

  hit(clientX, clientY) {
    if (!this.body) return null;
    const box = this.canvas.getBoundingClientRect(), r = this.renderer, px = new Uint8Array(4);
    this.camera.setViewOffset(box.width, box.height, clientX - box.left, clientY - box.top, 1, 1);
    this.props.visible = false;
    this.body.material = this.pickMat;
    const alpha = r.getClearAlpha();
    r.setRenderTarget(this.pickTarget);
    r.setClearAlpha(0);
    r.clear();
    r.render(this.scene, this.camera);
    r.readRenderTargetPixels(this.pickTarget, 0, 0, 1, 1, px);
    r.setRenderTarget(null);
    r.setClearAlpha(alpha);
    this.body.material = this.skin;
    this.props.visible = true;
    this.camera.clearViewOffset();
    return px[3] && px[1] > 127 ? this.info.parts[px[0] - 1]?.group ?? null : null;
  }
}
