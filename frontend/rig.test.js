// Moves the figure's skin the way the shader in stage.js does, without a browser, and checks that muscles behave.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("data:text/javascript," + encodeURIComponent(`export const resolve = (s, c, next) => s === "three" ? { url: ${JSON.stringify(new URL("vendor/three.module.min.js", import.meta.url).href)}, shortCircuit: true } : next(s, c);`));
const { Rig, pose } = await import("./rig.js");

const { BY_ID } = await import("./exercises.js");

function figure(sex) {
  const read = (f) => readFileSync(new URL(`models/${sex}.${f}`, import.meta.url));
  const info = JSON.parse(read("json")), b = read("bin"), n = info.verts;
  const rest = new Float32Array(n * 3), part = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) rest[i * 3 + k] = info.min[k] + (b.readUInt16LE(i * 24 + k * 2) / 65535) * info.size[k];
    part[i] = b.readUInt16LE(i * 24 + 6);
  }
  const rig = new Rig(info);
  const skin = (p) => {
    rig.solve(p);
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
  return { info, rig, rest, part, skin };
}

for (const sex of ["male", "female"]) test(`the chest and back stay slim when the ${sex} figure raises its arms`, () => {
  const f = figure(sex);
  const width = (p) => p.reduce((w, x, i) => (i % 3 === 0 && ["chest", "lats"].includes(f.info.parts[f.part[i / 3]].group) ? Math.max(w, Math.abs(x)) : w), 0);
  const up = f.skin(pose({ arm: { u: [0.1, 1, 0], f: [0, 0, 1], e: 5 } }));
  assert.ok(up.every(Number.isFinite));
  assert.ok(width(up) < width(f.rest) * 1.06, `${width(up)} is much wider than ${width(f.rest)}`);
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
