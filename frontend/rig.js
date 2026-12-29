// Turns a pose ("grip here, feet there, back this bent") into bone positions, and measures the muscles.
// Poses describe the left side; the right mirrors it unless the pose has its own `R`.
import { Vector3 as V3, Vector4, Quaternion as Quat, Matrix4 } from "three";

const v = (a) => new V3(a[0], a[1], a[2]);
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const RAD = Math.PI / 180;
const turn = (axis, deg) => new Quat().setFromAxisAngle(axis, deg * RAD);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const across = (a, dir) => a.clone().addScaledVector(dir, -a.dot(dir)).normalize();
const frame = (a, b) => new Quat().setFromRotationMatrix(new Matrix4().makeBasis(a, b, a.clone().cross(b)));

// Muscles that wrap around a joint: metres gained per radian the joint bends. A straight line between ends can't show this.
const WRAP = {
  vastus_lateralis: { knee: 0.042 }, vastus_medialis: { knee: 0.042 }, rectus_femoris: { knee: 0.042, hip: -0.035 }, sartorius: { knee: -0.02, hip: -0.04 },
  biceps_femoris: { hip: 0.06, knee: -0.035 }, semitendinosus: { hip: 0.06, knee: -0.035 }, semimembranosus: { hip: 0.06, knee: -0.035 },
  biceps_long: { elbow: -0.035, shoulder: -0.01 }, biceps_short: { elbow: -0.035, shoulder: -0.01 }, brachialis: { elbow: -0.025 }, brachioradialis: { elbow: -0.04 },
  triceps_lateral: { elbow: 0.025 }, triceps_medial: { elbow: 0.025 }, triceps_long: { elbow: 0.025, shoulder: 0.02 },
  gastroc_medial: { ankle: -0.05, knee: -0.015 }, gastroc_lateral: { ankle: -0.05, knee: -0.015 }, soleus_medial: { ankle: -0.05 }, soleus_lateral: { ankle: -0.05 },
  wrist_flexors: { wrist: -0.03 }, flexor_ulnaris: { wrist: -0.03 }, wrist_extensors: { wrist: 0.03 }, extensor_ulnaris: { wrist: 0.03 },
};

// Chest, back and shoulder muscles curve around the ribs and the joint, so they are measured by how far the arm points away from their pull
const PULL = {
  lat_upper: [0.2, -0.8, -0.6], lat_mid: [0.2, -0.8, -0.6], lat_lower: [0.2, -0.8, -0.6], teres: [0.2, -0.8, -0.6], infraspinatus: [0.7, 0, -0.7],
  delt_front: [0.2, 0.7, 0.7], delt_side: [0.5, 0.85, 0], delt_rear: [0.7, 0.5, -0.5],
  pec_upper: [-0.5, 0.3, 0.8], pec_mid: [-0.6, -0.1, 0.8], pec_lower: [-0.6, -0.7, 0.5],
};

export const STAND = {
  hip: [0, 0.965, 0], pitch: 0, yaw: 0, roll: 0, spine: 0, twist: 0, side: 0, head: 0, shrug: 0, reach: 0, curl: 0.35,
  arm: { u: [0.16, -1, 0.02], f: [0, 0, 1], e: 14, thumb: [-0.25, 0, 1] },
  leg: { a: [0.125, 0.085, -0.025], pole: [0.15, 0, 1], out: 8, down: 0, toes: 0 },
};

export const pose = (p) => {
  const q = { ...STAND, ...p };
  q.leg = p.leg?.u ? p.leg : { ...STAND.leg, ...p.leg };
  if (p.R) q.R = { arm: { ...(p.R.arm?.u || p.R.arm?.g ? {} : q.arm), ...p.R.arm }, leg: p.R.leg?.u ? p.R.leg : { ...(q.leg.u && p.R.leg ? STAND.leg : q.leg), ...p.R.leg } };
  return q;
};

const DIRS = new Set(["u", "f", "pole", "thumb", "fd"]);
function mixDir(a, b, t) {
  const p = v(a).normalize(), q = v(b).normalize(), ang = p.angleTo(q);
  if (ang < 1e-3) return b;
  const s = Math.sin(ang);
  return p.multiplyScalar(Math.sin((1 - t) * ang) / s).addScaledVector(q, Math.sin(t * ang) / s).toArray();
}
export function mix(a, b, t) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const p = a[k] ?? b[k], q = b[k] ?? a[k];
    if (typeof p === "number") out[k] = p + (q - p) * t;
    else if (Array.isArray(p)) out[k] = DIRS.has(k) ? mixDir(p, q, t) : p.map((x, i) => x + (q[i] - x) * t);
    else if (p && typeof p === "object") out[k] = mix(p, q, t);
    else out[k] = p;
  }
  return out;
}

export class Rig {
  constructor(info) {
    this.info = info;
    this.rest = Object.fromEntries(info.bones.map((b) => [b, v(info.joints[b])]));
    this.at = Object.fromEntries(info.bones.map((b) => [b, new V3()]));
    this.rot = Object.fromEntries(info.bones.map((b) => [b, new Quat()]));
    this.matrices = info.bones.map(() => new Matrix4());
    // What the shader needs: for every bone and then every guide, its turn, and half-way through the array its offset (dual quaternions)
    this.turns = info.bones.map(() => new Vector4());
    this.count = info.bones.length + info.guides.length;
    this.skin = new Float32Array(this.count * 8);
    this.guides = info.guides.map((g) => ({ ...g, at: v(g.at), along: v(g.along), dir: v(g.along).normalize(), tip: v(g.tip) }));
    this.index = Object.fromEntries(info.bones.map((b, i) => [b, i]));
    this.grip = { l: { at: new V3(), axis: new V3(), dir: new V3() }, r: { at: new V3(), axis: new V3(), dir: new V3() } };
    this.wrist = { l: 0, r: 0 };
    this.lengths = new Float32Array(info.parts.length).fill(1);
    this.paths = info.parts.map((p) => ({ pts: p.path.map(v), ids: p.bones.map((b) => this.index[b]) }));
    this.restLen = this.paths.map(({ pts }) => pts.slice(1).reduce((s, p, i) => s + p.distanceTo(pts[i]), 0));
  }

  child(bone, parent, q) {
    this.rot[bone].copy(this.rot[parent]).multiply(q);
    this.at[bone].copy(this.rest[bone]).sub(this.rest[parent]).applyQuaternion(this.rot[parent]).add(this.at[parent]);
  }

  // A point given in rest-pose coordinates, carried along by a bone
  carry(bone, p) {
    return p.clone().sub(this.rest[bone]).applyQuaternion(this.rot[bone]).add(this.at[bone]);
  }

  solve(p) {
    const { at, rot, rest } = this;
    at.hips.copy(v(p.hip));
    rot.hips.copy(turn(Y, p.yaw)).multiply(turn(X, p.pitch)).multiply(turn(Z, p.roll));
    const bend = (k) => turn(X, p.spine * k).multiply(turn(Y, p.twist * k)).multiply(turn(Z, p.side * k));
    this.child("spine", "hips", bend(0.45));
    this.child("chest", "spine", bend(0.55));
    this.child("neck", "chest", turn(X, p.head * 0.5));
    this.child("head", "neck", turn(X, p.head * 0.5));
    for (const s of ["l", "r"]) {
      this.arm(s, (s === "r" && p.R?.arm) || p.arm, p);
      this.leg(s, (s === "r" && p.R?.leg) || p.leg);
    }
    return this.show(rot, at);
  }

  // Hands every bone and guide over to the shader
  show(rot, at) {
    const { rest } = this;
    this.shown = { rot, at };
    this.info.bones.forEach((b, i) => {
      this.matrices[i].makeRotationFromQuaternion(rot[b]).setPosition(at[b]);
      this.matrices[i].multiply(new Matrix4().makeTranslation(-rest[b].x, -rest[b].y, -rest[b].z));
      // q and -q are the same turn, so keep each bone on its parent's side or the skin between them takes the long way round
      const q = this.turns[i].copy(rot[b]), parent = this.turns[this.index[this.info.parent[b]]];
      if (parent && q.dot(parent) < 0) q.negate();
      this.place(i, q, rest[b], at[b]);
    });
    this.guides.forEach((g, i) => this.guide(g, this.info.bones.length + i));
    return this;
  }

  // How far every joint is turned, as he is seen right now
  joints() {
    const { rot, at } = this.shown, { bones, parent } = this.info;
    return { hips: at.hips.clone(), turns: bones.map((b) => {
      const q = parent[b] ? rot[parent[b]].clone().invert().multiply(rot[b]) : rot[b].clone();
      return q.w < 0 ? q.set(-q.x, -q.y, -q.z, -q.w) : q;
    }) };
  }

  // Part of the way over from another pose. `old` is how much of that one is left, 1 to 0.
  // Every joint turns by itself, the way that leads past standing straight. Turning whole bones tore the skin when an arm swung up.
  melt(was, old) {
    const now = this.joints(), { rest } = this, rot = {}, at = { hips: now.hips.lerp(was.hips, old) };
    this.info.bones.forEach((b, i) => {
      const p = this.info.parent[b], [q, o] = [now.turns[i], was.turns[i]], mid = (k) => q[k] + (o[k] - q[k]) * old;
      rot[b] = new Quat(mid("x"), mid("y"), mid("z"), mid("w")).normalize();
      if (!p) return;
      rot[b].premultiply(rot[p]);
      at[b] = rest[b].clone().sub(rest[p]).applyQuaternion(rot[p]).add(at[p]);
    });
    return this.show(rot, at);
  }

  // Tells the shader that whatever was at `from` when standing is now at `to`, turned by q
  place(i, q, from, to) {
    const t = from.clone().applyQuaternion(q).negate().add(to).multiplyScalar(0.5);
    q.toArray(this.skin, i * 4);
    this.skin.set([t.x * q.w + t.y * q.z - t.z * q.y, t.y * q.w + t.z * q.x - t.x * q.z, t.z * q.w + t.x * q.y - t.y * q.x, -(t.x * q.x + t.y * q.y + t.z * q.z)], (this.count + i) * 4);
  }

  // Muscles from the trunk to the arm hang between their two ends, so they pull tight instead of folding when the arm goes up.
  // The shoulder muscle wraps the joint instead: along it, every point moves over from the shoulder blade's motion to the arm's.
  guide(g, i) {
    const base = new Vector4(0, 0, 0, 0), at = new V3(), tip = new V3(), p = new V3(), end = g.wrap ? g.at : g.tip;
    for (const [bone, w] of g.trunk) {
      base.addScaledVector(this.turns[bone], w);
      at.addScaledVector(p.copy(g.at).applyMatrix4(this.matrices[bone]), w);
      tip.addScaledVector(p.copy(end).applyMatrix4(this.matrices[bone]), w);
    }
    base.normalize();
    const pull = end.clone().applyMatrix4(this.matrices[g.arm]).sub(tip), heading = g.along.clone().applyQuaternion(base);
    if (g.wrap) heading.lerp(p.copy(g.along).applyQuaternion(this.turns[g.arm]), g.pull);
    heading.addScaledVector(pull, g.rise).normalize();
    const mid = base.multiplyScalar(1 - g.pull).addScaledVector(this.turns[g.arm], g.pull).normalize();
    const q = new Quat(mid.x, mid.y, mid.z, mid.w);
    q.premultiply(new Quat().setFromUnitVectors(g.dir.clone().applyQuaternion(q), heading));
    this.place(i, q, g.at, at.addScaledVector(pull, g.pull));
  }

  arm(s, a, p) {
    const { at, rot, rest } = this, m = s === "l" ? 1 : -1;
    const n = (b) => `${b}_${s}`, side = (q) => new V3(q[0] * m, q[1], q[2]);
    const upLen = rest[n("foreArm")].distanceTo(rest[n("upperArm")]), foreLen = rest[n("hand")].distanceTo(rest[n("foreArm")]);
    const rd = rest[n("foreArm")].clone().sub(rest[n("upperArm")]).normalize();
    const fd0 = rest[n("hand")].clone().sub(rest[n("foreArm")]).normalize();
    const rThumb = across(new V3(0.766 * m, 0.643, 0), rd), rFront = across(Z.clone(), rd);
    const inChest = a.frame !== "w" || a.u, vec = (q) => { const d = side(q).normalize(); return inChest ? d.applyQuaternion(rot.chest) : d; };
    const goal = a.g && (a.frame === "w" ? side(a.g) : this.carry(a.frame === "h" ? "hips" : "chest", side(a.g)));
    const thumb = vec(a.thumb ?? [-1, 0, 0]);
    const flat = a.fd && vec(a.fd);
    const u = new V3(), elbow = new V3(), wrist = new V3(), front = new V3(), fa = new V3(), handQ = new Quat();
    u.copy(a.u ? vec(a.u) : goal.clone().sub(at.chest).normalize());
    // The shoulder blade follows the arm, so shoulder and arm are solved together
    for (let i = 0; i < 4; i++) {
      const local = u.clone().applyQuaternion(rot.chest.clone().invert());
      const high = Math.acos(clamp(-local.y, -1, 1)) / RAD;
      const lift = clamp((high - 55) * 0.27, 0, 32) + p.shrug + (a.shrug ?? 0), fwd = local.z * 11 + p.reach + (a.reach ?? 0);
      this.child(n("clavicle"), "chest", turn(Z, (lift - 6) * m).multiply(turn(Y, -fwd * m)));
      const shoulder = this.carry(n("clavicle"), rest[n("upperArm")]);
      at[n("upperArm")].copy(shoulder);
      if (a.u) {
        front.copy(across(vec(a.f), u));
        fa.copy(u).multiplyScalar(Math.cos(a.e * RAD)).addScaledVector(front, Math.sin(a.e * RAD));
        elbow.copy(shoulder).addScaledVector(u, upLen);
        wrist.copy(elbow).addScaledVector(fa, foreLen);
      } else {
        if (i) {
          const off = (flat ? new V3(0.03, 0, 0.018) : new V3(0.074, 0, 0.026));
          const fingers = flat ?? fa, th = across(thumb, fingers), palm = fingers.clone().cross(th).multiplyScalar(m);
          wrist.copy(goal).addScaledVector(fingers, -off.x).addScaledVector(palm, -off.z);
        } else wrist.copy(goal);
        const line = wrist.clone().sub(shoulder), len = clamp(line.length(), 0.06, upLen + foreLen - 0.002);
        line.normalize();
        wrist.copy(shoulder).addScaledVector(line, len);
        const ca = clamp((upLen * upLen + len * len - foreLen * foreLen) / (2 * upLen * len), -1, 1);
        const out = across(vec(a.pole ?? [0.4, -1, -0.3]), line);
        elbow.copy(shoulder).addScaledVector(line, ca * upLen).addScaledVector(out, Math.sqrt(1 - ca * ca) * upLen);
        u.copy(elbow).sub(shoulder).normalize();
        fa.copy(wrist).sub(elbow).normalize();
        front.copy(across(out.negate(), u));
      }
    }
    const full = frame(u, front).multiply(frame(rd, rFront).invert());
    const swing = new Quat().setFromUnitVectors(rd.clone().applyQuaternion(rot[n("clavicle")]), u).multiply(rot[n("clavicle")]);
    rot[n("upperArm")].copy(swing).slerp(full, 0.5);
    rot[n("upperTwist")].copy(full);
    at[n("upperTwist")].copy(at[n("upperArm")]).addScaledVector(u, rest[n("upperTwist")].distanceTo(rest[n("upperArm")]));
    at[n("foreArm")].copy(elbow);
    const ang = u.angleTo(fa), hinge = u.clone().cross(front).normalize();
    const fore = new Quat().setFromAxisAngle(hinge, ang).multiply(full);
    // Line the bone up exactly with the wrist
    fore.premultiply(new Quat().setFromUnitVectors(fd0.clone().applyQuaternion(fore), fa));
    rot[n("foreArm")].copy(fore);
    const fingers = flat ?? fa;
    handQ.copy(frame(fingers, across(thumb, fingers)).multiply(frame(fd0, across(rThumb, fd0)).invert()));
    this.wrist[s] = (a.wrist ?? 0) * RAD;
    if (a.wrist) handQ.premultiply(new Quat().setFromAxisAngle(across(thumb, fingers), -a.wrist * m * RAD));
    at[n("hand")].copy(wrist);
    rot[n("hand")].copy(handQ);
    const plain = frame(fa, across(thumb, fa)).multiply(frame(fd0, across(rThumb, fd0)).invert());
    rot[n("foreTwist")].copy(fore).slerp(plain, 0.6);
    at[n("foreTwist")].copy(elbow).addScaledVector(fa, rest[n("foreTwist")].distanceTo(rest[n("foreArm")]));
    const curl = a.fd ? 0 : a.curl ?? p.curl, axis = rThumb.clone();
    this.child(n("fingers"), n("hand"), new Quat().setFromAxisAngle(axis, -85 * curl * m * RAD));
    this.child(n("fingers2"), n("fingers"), new Quat().setFromAxisAngle(axis, -95 * curl * m * RAD));
    this.child(n("thumb"), n("hand"), new Quat().setFromAxisAngle(rd, 45 * curl * m * RAD));
    const g = this.grip[s], dir = fd0.clone().applyQuaternion(handQ), ax = rThumb.clone().applyQuaternion(handQ);
    g.at.copy(wrist).addScaledVector(dir, 0.074).addScaledVector(dir.clone().cross(ax).multiplyScalar(m), 0.026);
    g.axis.copy(ax);
    g.dir.copy(dir);
  }

  leg(s, l) {
    const { at, rot, rest } = this, m = s === "l" ? 1 : -1;
    const n = (b) => `${b}_${s}`, side = (q) => new V3(q[0] * m, q[1], q[2]);
    const a = rest[n("shin")].distanceTo(rest[n("thigh")]), b = rest[n("foot")].distanceTo(rest[n("shin")]);
    const td = rest[n("shin")].clone().sub(rest[n("thigh")]).normalize(), sd = rest[n("foot")].clone().sub(rest[n("shin")]).normalize();
    const hip = this.carry("hips", rest[n("thigh")]);
    at[n("thigh")].copy(hip);
    const u = new V3(), sh = new V3(), front = new V3(), knee = new V3(), ankle = new V3(), foot = new Quat();
    if (l.u) {
      const vec = (q) => side(q).normalize().applyQuaternion(rot.hips);
      u.copy(vec(l.u));
      const back = across(vec(l.f), u);
      sh.copy(u).multiplyScalar(Math.cos(l.e * RAD)).addScaledVector(back, Math.sin(l.e * RAD));
      front.copy(back).negate();
      knee.copy(hip).addScaledVector(u, a);
      ankle.copy(knee).addScaledVector(sh, b);
    } else {
      foot.copy(turn(Y, l.out * m)).multiply(turn(X, l.down));
      ankle.copy(side(l.a));
      const line = ankle.clone().sub(hip), len = clamp(line.length(), 0.1, a + b - 0.001);
      line.normalize();
      ankle.copy(hip).addScaledVector(line, len);
      const ca = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1), out = across(side(l.pole), line);
      knee.copy(hip).addScaledVector(line, ca * a).addScaledVector(out, Math.sqrt(1 - ca * ca) * a);
      u.copy(knee).sub(hip).normalize();
      sh.copy(ankle).sub(knee).normalize();
      front.copy(across(out, u));
    }
    const thigh = frame(u, front).multiply(frame(td, across(Z.clone(), td)).invert());
    rot[n("thigh")].copy(thigh);
    at[n("shin")].copy(knee);
    const shin = new Quat().setFromUnitVectors(sd.clone().applyQuaternion(thigh), sh).multiply(thigh);
    rot[n("shin")].copy(shin);
    at[n("foot")].copy(ankle);
    if (l.u) foot.copy(shin).multiply(turn(X, l.point ?? 0));
    rot[n("foot")].copy(foot);
    this.child(n("toes"), n("foot"), turn(X, -(l.toes ?? 0)));
  }

  // How far each joint is bent, in radians
  bends(s) {
    const { at, rot } = this, dir = (a, b) => at[`${b}_${s}`].clone().sub(at[`${a}_${s}`]).normalize();
    const thigh = dir("thigh", "shin"), upper = dir("upperArm", "foreArm");
    const swing = (d, base) => { const q = d.clone().applyQuaternion(rot[base].clone().invert()); const a = Math.atan2(q.z, -q.y); return a < -2 ? a + 2 * Math.PI : a; };
    const toe = Z.clone().applyQuaternion(rot[`shin_${s}`].clone().invert().multiply(rot[`foot_${s}`]));
    return { knee: thigh.angleTo(dir("shin", "foot")), hip: swing(thigh, "hips"), elbow: upper.angleTo(dir("foreArm", "hand")), shoulder: swing(upper, "chest"), ankle: Math.atan2(-toe.y, toe.z), wrist: this.wrist[s], arm: upper.applyQuaternion(rot.chest.clone().invert()) };
  }

  // Length of every muscle compared with standing at rest: below 1 is shortened, above 1 is stretched
  measure() {
    const a = new V3(), b = new V3(), bends = { l: this.bends("l"), r: this.bends("r") };
    this.paths.forEach(({ pts, ids }, i) => {
      const { name, side } = this.info.parts[i], wrap = WRAP[name];
      if (wrap) {
        this.lengths[i] = 1 + Object.entries(wrap).reduce((t, [j, r]) => t + r * bends[side][j], 0) / this.restLen[i];
        return;
      }
      if (PULL[name]) {
        const [x, y, z] = PULL[name];
        this.lengths[i] = 0.75 + (0.06 * bends[side].arm.angleTo(a.set(side === "l" ? x : -x, y, z))) / this.restLen[i];
        return;
      }
      let sum = 0;
      a.copy(pts[0]).applyMatrix4(this.matrices[ids[0]]);
      for (let k = 1; k < pts.length; k++) {
        b.copy(pts[k]).applyMatrix4(this.matrices[ids[k]]);
        sum += a.distanceTo(b);
        a.copy(b);
      }
      this.lengths[i] = sum / this.restLen[i];
    });
    return this.lengths;
  }
}
