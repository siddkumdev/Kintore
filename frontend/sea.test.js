import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("equipment changes colour exactly where the water is drawn", () => {
  const numbers = (file, formula) => readFileSync(new URL(file, import.meta.url), "utf8").match(formula)[1].match(/\d*\.?\d+/g).map(Number);
  const drawn = numbers("sea.js", /const wave = .*? => (.*);/);
  assert.equal(drawn.length, 11);
  assert.deepEqual(numbers("ink.js", /sea\.z \* \((.*)\);/), drawn);
  // The coach's voice: the same eight bumps
  assert.deepEqual(numbers("ink.js", /float d = (.*?); up/), numbers("sea.js", /const d = (.*?); up/));
});
