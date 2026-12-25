import test from "node:test";
import assert from "node:assert/strict";
import { EXERCISES, planFor, progress, daysThisWeek } from "./plan.js";
import { VIEWS } from "./body.js";

test("every level and goal gets a usable plan for every muscle", () => {
  for (const muscle of Object.keys(EXERCISES))
    for (const level of [0, 1, 2])
      for (const goal of ["strength", "muscle", "fitness"])
        assert.ok(planFor({ level, goal }, muscle).length >= 2, `${muscle} ${level} ${goal}`);
});

test("beginners never see harder exercises, regulars see theirs first", () => {
  const names = (level) => planFor({ level, goal: "muscle" }, "back").map((e) => e.name);
  assert.deepEqual(names(0), ["Lat pulldown", "Seated cable row"]);
  assert.equal(names(2)[0], "Pull-up");
});

test("every muscle can be tapped on the body, and every tap has exercises", () => {
  const drawn = new Set(Object.values(VIEWS).flatMap((v) => Object.keys(v)));
  assert.deepEqual([...drawn].sort(), Object.keys(EXERCISES).sort());
});

test("a full bar moves you up a level", () => {
  assert.deepEqual(progress(7), { level: 1, loaded: 7 });
  assert.deepEqual(progress(8), { level: 2, loaded: 0 });
});

test("the week runs Monday to Sunday", () => {
  const days = ["2026-12-20", "2026-12-21", "2026-12-25"];
  assert.equal(daysThisWeek(days, new Date(2026, 11, 25)), 2);
  assert.equal(daysThisWeek(days, new Date(2026, 11, 27)), 2);
  assert.equal(daysThisWeek(days, new Date(2026, 11, 28)), 0);
});
