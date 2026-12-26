// Gym equipment, built from simple shapes and attached to the figure's hands, feet or the floor.
import * as THREE from "three";

const mat = (color, rough = 0.55, metal = 0.2) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const STEEL = mat(0xaab4ab, 0.35, 0.6), IRON = mat(0x353c36, 0.6, 0.3), PAD = mat(0x262c27, 0.85, 0), FRAME = mat(0x4a534b, 0.5, 0.4), RUBBER = mat(0x1d221e, 0.9, 0), FLOOR = mat(0x171c18, 1, 0), CLOTH = mat(0xc4ccc2, 0.95, 0);
const V = (a) => new THREE.Vector3(...a), UP = new THREE.Vector3(0, 1, 0);
const tube = (r, len, m, r2 = r) => new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 20), m);
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const along = (o, dir) => o.quaternion.setFromUnitVectors(UP, dir);

// A tube that can be stretched between two moving points
function link(r, m) {
  const o = tube(r, 1, m);
  o.between = (a, b) => {
    const d = b.clone().sub(a), l = d.length();
    o.position.copy(a).addScaledVector(d, 0.5);
    o.scale.y = l;
    along(o, d.divideScalar(l || 1));
  };
  return o;
}

function bar(len, plate, width = 0.035) {
  const g = new THREE.Group();
  g.add(tube(0.014, len, STEEL));
  for (const s of plate ? [-1, 1] : []) {
    const p = tube(plate, width, IRON), hub = tube(plate * 0.3, width * 1.3, STEEL), collar = tube(0.026, 0.05, STEEL);
    p.position.y = hub.position.y = s * (len / 2 - 0.12);
    collar.position.y = s * (len / 2 - 0.05);
    g.add(p, hub, collar);
  }
  return g;
}

function dumbbell(size = 1) {
  const g = new THREE.Group();
  g.add(tube(0.015, 0.15, STEEL));
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * size, 0.052 * size, 0.075 * size, 6), IRON);
    h.position.y = s * (0.072 + 0.0375 * size);
    g.add(h);
  }
  return g;
}

function kettlebell() {
  const g = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 18), IRON), ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.015, 10, 28), STEEL);
  ball.position.y = -0.135;
  ring.position.y = -0.025;
  ring.rotation.y = 0;
  g.add(ball, ring);
  return g;
}

export function buildProps(group, ex, rig) {
  const updates = [], put = (o) => (group.add(o), o);
  const mid = () => rig.grip.l.at.clone().add(rig.grip.r.at).multiplyScalar(0.5);
  const span = () => rig.grip.l.at.clone().sub(rig.grip.r.at).normalize();
  const floor = put(new THREE.Mesh(new THREE.CircleGeometry(1.15, 64), FLOOR));
  floor.userData.floor = true;
  floor.rotation.x = -Math.PI / 2;
  const post = (x, y, z, r = 0.025) => { const p = put(tube(r, y, FRAME)); p.position.set(x, y / 2, z); return p; };

  const kinds = {
    barbell({ len = 1.75, plate = 0.2, at = "hands" }) {
      const b = put(bar(len, plate));
      updates.push(() => {
        if (at === "hands") { b.position.copy(mid()); along(b, span()); return; }
        const [bone, p] = at === "back" ? ["chest", [0, 1.462, -0.118]] : at === "hips" ? ["hips", [0, 0.985, 0.125]] : ["chest", [0, 1.478, 0.105]];
        b.position.copy(rig.carry(bone, V(p)));
        along(b, new THREE.Vector3(1, 0, 0).applyQuaternion(rig.rot[bone]));
      });
    },
    dumbbells({ size = 1, sides = "lr" }) {
      for (const s of sides) {
        const d = put(dumbbell(size));
        updates.push(() => { d.position.copy(rig.grip[s].at); along(d, rig.grip[s].axis); });
      }
    },
    dumbbell({ size = 1.25, upright = true }) {
      const d = put(dumbbell(size));
      updates.push(() => { d.position.copy(mid()); along(d, upright ? rig.grip.l.axis : span()); });
    },
    kettlebell({ hands = "both" }) {
      const k = put(kettlebell());
      updates.push(() => {
        k.position.copy(hands === "both" ? mid() : rig.grip[hands].at);
        along(k, rig.grip[hands === "r" ? "r" : "l"].dir.clone().negate());
      });
    },
    plate({ r = 0.17 }) {
      const p = put(tube(r, 0.035, IRON));
      updates.push(() => { p.position.copy(mid()); along(p, rig.grip.l.dir); });
    },
    // A padded surface: centre, size and tilt in degrees, with a leg down to the floor
    pad({ at, size, tilt = 0, legs = true, roll = 0 }) {
      const p = put(box(...size, PAD));
      p.position.set(...at);
      p.rotation.set(tilt * Math.PI / 180, 0, roll * Math.PI / 180);
      if (legs) for (const z of size[2] > 0.7 ? [-0.36, 0.36] : [0]) {
        const y = at[1] - Math.sin(tilt * Math.PI / 180) * z * size[2] - size[1] / 2;
        if (y > 0.05) post(at[0], y, at[2] + z * size[2] * Math.cos(tilt * Math.PI / 180), 0.03);
      }
    },
    box({ at, size }) { put(box(...size, FRAME)).position.set(...at); },
    mat() { const m = put(box(0.75, 0.02, 1.95, PAD)); m.position.y = 0.0; },
    // Fixed bar overhead or at the sides
    rail({ y, z = 0, x = 0, len = 1.3, dir = "x", posts = true }) {
      const b = put(tube(0.016, len, STEEL));
      b.position.set(x, y, z);
      along(b, dir === "x" ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
      if (posts) for (const s of [-1, 1]) dir === "x" ? post(x + s * len / 2, y, z) : post(x, y, z + s * len / 2);
    },
    cable({ from, hands = "both", handle = "bar", len = 0.5, tower = true, at }) {
      const c = put(link(0.004, STEEL)), wheel = put(tube(0.045, 0.02, IRON)), f = V(from);
      wheel.position.copy(f);
      wheel.rotation.z = Math.PI / 2;
      if (tower) {
        const back = Math.abs(from[0]) > 0.5 ? [Math.sign(from[0]) * 0.1, 0] : [0, Math.sign(from[2]) * 0.1];
        const t = put(box(0.1, 2.15, 0.1, FRAME));
        t.position.set(from[0] + back[0], 1.075, from[2] + back[1]);
      }
      const h = handle === "bar" ? put(bar(len, 0)) : null;
      const ropes = handle === "rope" ? [put(link(0.011, STEEL)), put(link(0.011, STEEL))] : null;
      updates.push(() => {
        const end = at ? rig.at[at].clone() : hands === "both" ? mid() : rig.grip[hands].at.clone();
        if (h) { h.position.copy(end); along(h, hands === "both" ? span() : rig.grip[hands].axis); }
        if (ropes) {
          end.addScaledVector(f.clone().sub(end).normalize(), 0.14);
          ropes[0].between(end, rig.grip.l.at);
          ropes[1].between(end, rig.grip.r.at);
        }
        c.between(f, end);
      });
    },
    // A band or a looped towel: between the hands, or from the feet up to them
    band({ from = "hands" }) {
      const n = from === "feet" ? 3 : from === "hands" ? 1 : 2, parts = Array.from({ length: n }, () => put(link(0.013, CLOTH)));
      const sole = (b) => rig.carry(b, rig.rest[b].clone().add(V([0, -0.07, 0.06])));
      updates.push(() => {
        const { l, r } = rig.grip;
        if (from === "hands") return parts[0].between(l.at, r.at);
        const a = sole(from === "feet" ? "foot_l" : from), b = sole(from === "feet" ? "foot_r" : from);
        parts[0].between(a, l.at);
        parts[1].between(b, r.at);
        parts[2]?.between(a, b);
      });
    },
    // A rolled towel in the hands, or a flat one under the heels
    towel({ under }) {
      const o = put(under ? box(0.42, 0.015, 0.24, CLOTH) : link(0.03, CLOTH));
      updates.push(() => under ? o.position.copy(rig.at.foot_l).add(rig.at.foot_r).multiplyScalar(0.5).setY(0.008) : o.between(rig.grip.l.at, rig.grip.r.at));
    },
    // Moving machine parts
    levers({ pivot, r = 0.022 }) {
      for (const s of "lr") {
        const m = s === "l" ? 1 : -1, a = put(link(r, FRAME)), g = put(tube(0.017, 0.14, STEEL)), p = V([pivot[0] * m, pivot[1], pivot[2]]);
        updates.push(() => { a.between(p, rig.grip[s].at); g.position.copy(rig.grip[s].at); along(g, rig.grip[s].axis); });
      }
    },
    roller({ on = "foot", off = [0, 0.05, 0.075], pivot, len = 0.44 }) {
      const r = put(tube(0.045, len, PAD)), arm = pivot && put(link(0.02, FRAME));
      r.rotation.z = Math.PI / 2;
      updates.push(() => {
        const a = ["l", "r"].map((s) => { const b = `${on}_${s}`; return rig.carry(on === "foot" ? `shin_${s}` : b, rig.rest[b].clone().add(V(off))); });
        r.position.copy(a[0]).add(a[1]).multiplyScalar(0.5);
        arm?.between(V(pivot), r.position);
      });
    },
    sled({ rail: [from, to] }) {
      const p = put(box(0.62, 0.42, 0.04, FRAME));
      for (const s of [-1, 1]) put(link(0.02, STEEL)).between(V([s * 0.36, from[0], from[1]]), V([s * 0.36, to[0], to[1]]));
      updates.push(() => {
        const a = rig.carry("foot_l", V([0, 0, 0.03]).add(new THREE.Vector3(rig.rest.foot_l.x, -0.02, 0))), b = rig.carry("foot_r", V([0, 0, 0.03]).add(new THREE.Vector3(rig.rest.foot_r.x, -0.02, 0)));
        p.position.copy(a.add(b).multiplyScalar(0.5));
        p.quaternion.copy(rig.rot.foot_l).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
        p.position.x = 0;
      });
    },
    wheel() {
      const w = put(tube(0.09, 0.05, IRON)), a = put(tube(0.013, 0.34, STEEL));
      updates.push(() => { w.position.copy(mid()); a.position.copy(mid()); along(w, span()); along(a, span()); });
    },
    rope() {
      const pts = 40, g = new THREE.BufferGeometry(), line = put(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xaab4ab })));
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((pts + 1) * 3), 3));
      line.frustumCulled = false;
      updates.push((t) => {
        const a = rig.grip.l.at, b = rig.grip.r.at, w = -t * Math.PI * 2 + Math.PI / 2;
        for (let i = 0; i <= pts; i++) {
          const k = i / pts, s = Math.sin(Math.PI * k), q = a.clone().lerp(b, k), wide = (0.5 - k) * s * 0.5;
          g.attributes.position.setXYZ(i, q.x + wide, Math.max(q.y + Math.sin(w) * s * 1.0, 0.01), q.z + Math.cos(w) * s * 1.0);
        }
        g.attributes.position.needsUpdate = true;
      });
    },
  };
  for (const [kind, opt = {}] of ex.props ?? []) kinds[kind](opt);
  return (r, t) => updates.forEach((f) => f(t));
}
