// Turns a photo into the 3D machine: the picture breaks into particles that fly onto the machine's surface,
// then the machine and the figure appear from the floor up.
import * as THREE from "three";

const FLY = 2.8, RISE = 1.1;

const VERT = /* glsl */ `
uniform float t, cell;
in vec3 to, tint;
in float delay;
out vec3 vTint;
out float vK;
void main() {
  float k = smoothstep(delay, delay + .42, t), lift = sin(3.14159 * k);
  vec3 p = mix(position, to, k);
  p += lift * .22 * vec3(sin(delay * 60. + p.y * 5.), cos(delay * 47. + p.x * 4.), sin(delay * 31. + p.y * 3.));
  vTint = tint;
  vK = k;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  gl_PointSize = mix(cell, max(cell * .32, 1.5), smoothstep(0., .35, k));
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform vec3 neon;
uniform float t;
in vec3 vTint;
in float vK;
out vec4 color;
void main() { color = vec4(mix(vTint, neon, smoothstep(.45, .95, vK)), 1. - smoothstep(.86, 1., t)); }`;

// Random points spread evenly over the equipment, leaving out the floor
function surface(group, count) {
  const tris = [], areas = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let sum = 0;
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.isMesh || o.userData.floor) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index;
    for (let i = 0; i < (idx ? idx.count : pos.count); i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
      const u = b.clone().sub(a), w = c.clone().sub(a);
      sum += u.clone().cross(w).length();
      tris.push([a.clone(), u, w]);
      areas.push(sum);
    }
  });
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = Math.random() * sum;
    let lo = 0, hi = areas.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (areas[m] < r) lo = m + 1; else hi = m; }
    let u = Math.random(), w = Math.random();
    if (u + w > 1) { u = 1 - u; w = 1 - w; }
    a.copy(tris[lo][0]).addScaledVector(tris[lo][1], u).addScaledVector(tris[lo][2], w).toArray(out, i * 3);
  }
  return out;
}

// `photo` is a canvas that covers the stage exactly, or null to only build the machine up from the floor
export function morph(stage, photo, done) {
  stage.settle();
  const { camera, canvas, renderer, scene, uniforms } = stage, start = photo ? FLY : 0;
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), -0.1);
  let points = null, time = 0;

  if (photo) {
    const w = canvas.clientWidth, h = canvas.clientHeight, cell = Math.sqrt((w * h) / 30000);
    const nx = Math.ceil(w / cell), ny = Math.ceil(h / cell), n = nx * ny;
    const small = Object.assign(document.createElement("canvas"), { width: nx, height: ny }), ctx = small.getContext("2d");
    // Same crop as "object-fit: cover" on the page
    const s = Math.max(w / photo.width, h / photo.height), sw = w / s, sh = h / s;
    ctx.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) / 2, sw, sh, 0, 0, nx, ny);
    const px = ctx.getImageData(0, 0, nx, ny).data, from = new Float32Array(n * 3), tint = new Float32Array(n * 3), delay = new Float32Array(n);
    // The picture hangs in front of the camera, filling the view, so the swap from photo to particles can't be seen
    const deep = 1.6, high = deep * Math.tan((camera.fov * Math.PI) / 360), wide = high * camera.aspect;
    const right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3(), p = new THREE.Vector3();
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(right, up, back);
    for (let i = 0; i < n; i++) {
      const x = ((i % nx) + 0.5) / nx * 2 - 1, y = 1 - (Math.floor(i / nx) + 0.5) / ny * 2;
      p.copy(camera.position).addScaledVector(back, -deep).addScaledVector(right, x * wide).addScaledVector(up, y * high).toArray(from, i * 3);
      for (let k = 0; k < 3; k++) tint[i * 3 + k] = px[i * 4 + k] / 255;
      delay[i] = 0.06 + 0.3 * Math.min(1, Math.hypot(x, y) / 1.3) * (0.6 + 0.4 * Math.random()) + 0.1 * Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(from, 3));
    g.setAttribute("to", new THREE.BufferAttribute(surface(stage.props, n), 3));
    g.setAttribute("tint", new THREE.BufferAttribute(tint, 3));
    g.setAttribute("delay", new THREE.BufferAttribute(delay, 1));
    points = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, glslVersion: THREE.GLSL3, transparent: true, depthWrite: false,
      uniforms: { t: { value: 0 }, cell: { value: Math.ceil(cell * renderer.getPixelRatio()) + 1 }, neon: uniforms.cNeon },
    }));
    points.frustumCulled = false;
    scene.add(points);
  }

  const end = () => {
    if (points) { scene.remove(points); points.geometry.dispose(); points.material.dispose(); }
    renderer.clippingPlanes = [];
    uniforms.reveal.value = 99;
    stage.morph = null;
  };
  renderer.clippingPlanes = [plane];
  uniforms.reveal.value = -1;
  stage.morph = {
    stop: end,
    step(dt) {
      time += dt;
      const ramp = (a, len) => Math.min(1, Math.max(0, (time - a) / len));
      if (points) points.material.uniforms.t.value = ramp(0, start);
      plane.constant = -0.1 + 2.5 * ramp(start * 0.62, start * 0.38 || RISE * 0.6);
      uniforms.reveal.value = -0.05 + 2.5 * ramp(start + (photo ? 0 : RISE * 0.5), RISE);
      if (time > start + RISE * 1.5) { end(); done?.(); }
    },
  };
  stage.frame(0);
}
