// Moves the figure's skin the way the shader in stage.js does, without a browser, and checks that muscles behave.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("data:text/javascript," + encodeURIComponent(`export const resolve = (s, c, next) => s === "three" ? { url: ${JSON.stringify(new URL("vendor/three.module.min.js", import.meta.url).href)}, shortCircuit: true } : next(s, c);`));
const { Rig, mix, pose } = await import("./rig.js");
const { Vector3 } = await import("three");

const { BY_ID } = await import("./exercises.js");
const { AREAS } = await import("./plan.js");
const { LIFTS, WAYS } = await import("./carry.js");
const { hold } = await import("./word.js");

function figure(sex) {
  const read = (f) => readFileSync(new URL(`models/${sex}.${f}`, import.meta.url));
  const info = JSON.parse(read("json")), b = read("bin"), n = info.verts;
  const rest = new Float32Array(n * 3), part = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) rest[i * 3 + k] = info.min[k] + (b.readUInt16LE(i * 24 + k * 2) / 65535) * info.size[k];
    part[i] = b[i * 24 + 6];
  }
  const rig = new Rig(info);
  const skin = (p, was, old) => {
    rig.solve(p);
    if (was) rig.melt(was, old);
    const out = new Float32Array(n * 3), q = new Float64Array(8), S = rig.skin;
    for (let i = 0; i < n; i++) {
      q.fill(0);
      for (let k = 0; k < 4; k++) {
        const j = b[i * 24 + 16 + k], w = b[i * 24 + 20 + k];
        for (let c = 0; c < 4; c++) { q[c] += S[j * 4 + c] * w; q[c + 4] += S[(rig.count + j) * 4 + c] * w; }
      }
      const l = Math.hypot(q[0], q[1], q[2], q[3]), [x, y, z, w, X, Y, Z, W] = q.map((v) => v / l), [a, e, f] = rest.subarray(i * 3, i * 3 + 3);
      const u = y * f - z * e + w * a, v = z * a - x * f + w * e, t = x * e - y * a + w * f;
      out[i * 3] = a + 2 * (y * t - z * v) + 2 * (w * X - W * x + y * Z - z * Y);
      out[i * 3 + 1] = e + 2 * (z * u - x * t) + 2 * (w * Y - W * y + z * X - x * Z);
      out[i * 3 + 2] = f + 2 * (x * v - y * u) + 2 * (w * Z - W * z + x * Y - y * X);
    }
    return out;
  };
  const tris = new Uint16Array(b.buffer.slice(b.byteOffset + n * 24, b.byteOffset + n * 24 + info.tris * 6));
  return { info, rig, rest, part, skin, tris };
}

for (const sex of ["male", "female"]) test(`the chest and back stay slim when the ${sex} figure raises its arms`, () => {
  const f = figure(sex);
  const width = (p) => p.reduce((w, x, i) => (i % 3 === 0 && ["chest", "lats"].includes(f.info.parts[f.part[i / 3]].group) ? Math.max(w, Math.abs(x)) : w), 0);
  const up = f.skin(pose({ arm: { u: [0.1, 1, 0], f: [0, 0, 1], e: 5 } }));
  assert.ok(up.every(Number.isFinite));
  assert.ok(width(up) < width(f.rest) * 1.06, `${width(up)} is much wider than ${width(f.rest)}`);
});

for (const sex of ["male", "female"]) test(`the ${sex} skin holds together while one pose melts into another`, () => {
  const { rig, skin, tris } = figure(sex);
  const longest = (s) => tris.reduce((most, a, t) => { const i = a * 3, j = tris[t % 3 === 2 ? t - 2 : t + 1] * 3; return Math.max(most, Math.hypot(s[i] - s[j], s[i + 1] - s[j + 1], s[i + 2] - s[j + 2])); }, 0);
  for (const from of [{}, BY_ID["calf-raise"].keys[0], BY_ID["leg-curl"].keys[0], BY_ID["diamond-push-up"].keys.at(-1)]) for (const [i, way] of WAYS.entries()) {
    const usual = Math.max(longest(skin(pose(way))), longest(skin(pose(from)))), was = rig.joints();
    for (const old of [0.8, 0.4]) { const most = longest(skin(pose(way), was, old)); assert.ok(most < usual + 0.03, `torn ${most.toFixed(2)} m wide on the way to pose ${i}`); }
  }
});

for (const sex of ["male", "female"]) test(`the ${sex} shoulder muscle does not crumple when the arms go up`, () => {
  const { info, rest, part, skin, tris } = figure(sex), edges = new Map(), faces = [];
  for (let t = 0; t < tris.length; t += 3) {
    const v = [...tris.subarray(t, t + 3)];
    if (info.parts[part[v[0]]].group !== "shoulders") continue;
    v.forEach((a, k) => { const c = v[(k + 1) % 3], e = Math.min(a, c) * 65536 + Math.max(a, c); edges.set(e, [...(edges.get(e) ?? []), faces.length]); });
    faces.push(v);
  }
  const bends = (p) => {
    const at = (i) => new Vector3().fromArray(p, i * 3), n = faces.map(([a, c, d]) => at(c).sub(at(a)).cross(at(d).sub(at(a))));
    return [...edges.values()].filter((e) => e.length === 2).map(([a, c]) => n[a].angleTo(n[c]));
  };
  const flat = bends(rest), up = bends(skin(pose(BY_ID["lateral-raise"].keys.at(-1))));
  const share = up.filter((x, i) => x - flat[i] > Math.PI / 2).length / up.length;
  assert.ok(share < 0.008, `${(share * 100).toFixed(1)}% of the shoulder is folded`);
});

test("muscles are shortest where the exercise squeezes them", () => {
  const { rig, info } = figure("male");
  const length = (key, group) => { const l = rig.solve(pose(key)).measure(); return info.parts.reduce((s, p, i) => s + (p.group === group ? l[i] : 0), 0); };
  // Exercises that start stretched and end squeezed
  for (const [id, group] of [["dumbbell-curl", "biceps"], ["barbell-row", "lats"], ["pull-up", "lats"], ["overhead-press", "shoulders"], ["lateral-raise", "shoulders"], ["dumbbell-fly", "chest"], ["cable-pushdown", "triceps"]]) {
    const { keys } = BY_ID[id];
    assert.ok(length(keys.at(-1), group) < length(keys[0], group), id);
  }
});

for (const sex of ["male", "female"]) test(`the ${sex} figure lifts the word with the muscle people touch, and never drops it`, () => {
  const { rig, info } = figure(sex);
  for (const [area, keys] of Object.entries(LIFTS)) {
    const [from, to] = [0, 1].map((t) => [...rig.solve(pose(mix(...keys, t))).measure()]);
    const most = Math.max(...info.parts.map((p, i) => (AREAS[area].includes(p.group) ? Math.abs(from[i] - to[i]) / from[i] : 0)));
    assert.ok(most > 0.02, `${area} only changes by ${(most * 100).toFixed(1)}%`);
  }
  for (const [i, p] of [...WAYS, ...Object.values(LIFTS).flat()].entries()) {
    rig.solve(pose(p));
    const at = rig.carry("chest", new Vector3(...p.bar)), near = Math.min(...["l", "r"].map((s) => Math.abs(rig.at[`hand_${s}`].y - at.y)));
    assert.ok(near < 0.16, `pose ${i}: his nearest hand is ${(near * 100).toFixed(0)} cm from the word`);
  }
});

test("his hands hold a letter, not the air next to it", () => {
  // Like DAY, 1 m wide: a flat D, a gap, the two feet of an A, and a Y that only touches the ground in the middle
  const low = Array.from({ length: 100 }, (_, i) => (i < 32 || (i > 35 && i < 45) || (i > 53 && i < 63) || (i > 74 && i < 86) ? 0 : i < 70 ? 0.2 : 0.45));
  const [left] = hold(low, 1, -0.37), [right, up] = hold(low, 1, 0.37);
  assert.ok(Math.abs(left + 0.37) < 0.01, `the D is right there, but he holds ${left}`);
  assert.ok(right > 0.27 && right < 0.33 && up === 0, `the foot of the Y is at 0.30, not at ${right}`);
  // Letters that start higher get a higher hand
  assert.equal(hold(low.map((v) => v + 0.05), 1, 0.37)[1], 0.05);
});

test("people can tell the two figures apart", () => {
  const [him, her] = ["male", "female"].map((sex) => {
    const { info, rest, part } = figure(sex), arms = ["shoulders", "biceps", "triceps", "forearms"];
    const wide = (low, high) => rest.reduce((w, x, i) => (i % 3 === 0 && rest[i + 1] > low && rest[i + 1] < high && Math.abs(x) < 0.25 && !arms.includes(info.parts[part[i / 3]].group) ? Math.max(w, Math.abs(x)) : w), 0);
    return { waist: wide(1.09, 1.13) / wide(0.86, 0.94), shoulders: info.joints.upperArm_l[0] / wide(0.86, 0.94), hair: info.parts.some((p) => p.group === "hair") };
  });
  assert.ok(her.waist < him.waist * 0.85, `waist to hips: ${her.waist.toFixed(2)} and ${him.waist.toFixed(2)}`);
  assert.ok(her.shoulders < him.shoulders * 0.75, `shoulders to hips: ${her.shoulders.toFixed(2)} and ${him.shoulders.toFixed(2)}`);
  assert.ok(her.hair && !him.hair);
});
