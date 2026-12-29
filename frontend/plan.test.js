import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COACH, coachMoment } from "./coach.js";
import { LIST, BY_ID, KIT, AREAS, ROUTINES, aim, paceOf, areasOf, addInk, drawn, inkFrom, fromPlans, areaOf, canDo, forArea, planFor, routineFor, movesOn, moveOfTheDay, progress, daysThisWeek, streak, glow, dayPlan } from "./plan.js";

const LEVELS = [0, 1, 2];

test("every level and goal gets a plan for every muscle", () => {
  for (const area of Object.keys(AREAS)) for (const level of LEVELS) for (const goal of ["strength", "muscle", "fitness"])
    assert.ok(planFor({ level, goal }, area).length >= 2, `${area} ${level} ${goal}`);
});

test("every routine has five different exercises at every level", () => {
  for (const r of Object.values(ROUTINES)) for (const level of LEVELS) assert.equal(new Set(routineFor({ level }, r.areas)).size, 5);
});

test("with any equipment, or none, every muscle has moves and every routine is full", () => {
  for (const kit of [[], ...Object.keys(KIT).map((k) => [k]), Object.keys(KIT)]) for (const level of LEVELS) {
    const user = { level, goal: "muscle", kit };
    for (const area of Object.keys(AREAS)) assert.ok(planFor(user, area).length >= 2, `${kit} ${level} ${area}`);
    for (const r of Object.values(ROUTINES)) assert.equal(new Set(routineFor(user, r.areas)).size, 5);
  }
});

test("nobody gets a move they don't have the equipment for", () => {
  const can = (id, kit) => canDo(BY_ID[id], kit);
  assert.ok(can("floor-press", ["dumbbells"]) && !can("dumbbell-bench", ["dumbbells"]) && can("dumbbell-bench", ["dumbbells", "incline"]));
  assert.ok(can("goblet-squat", ["kettlebell"]) && !can("lat-pulldown", Object.keys(KIT)) && can("lat-pulldown", null));
  assert.ok(!can("hand-resisted-curl", null) && can("hand-resisted-curl", []));
  assert.ok(LIST.every((x) => x.needs.flatMap((n) => n.split("|")).every((n) => n === "gym" || n in KIT)));
  const plan = (id) => ({ id, sets: 3, target: "10 reps" });
  assert.deepEqual(fromPlans([[plan("bench-press"), plan("push-up"), plan("knee-push-up")], [plan("superman"), plan("dumbbell-row")]], { level: 1, kit: [] }).ids, ["superman", "push-up", "knee-push-up"]);
  assert.equal(forArea({ level: 0, kit: ["dumbbells"] }, "biceps")[0].id, "dumbbell-curl");
});

test("a routine is shorter when a muscle runs out of moves", () => {
  assert.deepEqual(routineFor({ level: 0, kit: [] }, ["biceps"]).length, 2);
});

test("beginners never see harder exercises", () => {
  const ids = Object.values(ROUTINES).flatMap((r) => routineFor({ level: 0 }, r.areas));
  assert.ok(ids.every((id) => LIST.find((x) => x.id === id).level === 0));
});

test("exercises you haven't done come first", () => {
  const p = { level: 1, goal: "muscle" }, first = planFor(p, "chest")[0].id;
  assert.notEqual(planFor(p, "chest", { [first]: 1 })[0].id, first);
});

test("the move of the day stays the same all day and is never one you know", () => {
  const a = moveOfTheDay({ level: 0 }, {}, "2026-12-25");
  assert.equal(moveOfTheDay({ level: 0 }, {}, "2026-12-25"), a);
  const other = LIST.find((x) => x.level === 0 && x !== a).id;
  assert.equal(moveOfTheDay({ level: 0 }, { [other]: 1 }, "2026-12-25"), a);
  assert.notEqual(moveOfTheDay({ level: 0 }, { [a.id]: 0 }, "2026-12-25").id, a.id);
  assert.equal(moveOfTheDay({ level: 2 }, Object.fromEntries(LIST.map((x) => [x.id, 0])), "2026-12-25"), null);
});

test("every exercise names muscles that exist on both figures", () => {
  assert.equal(new Set(LIST.map((x) => x.id)).size, LIST.length);
  for (const sex of ["male", "female"]) {
    const parts = JSON.parse(readFileSync(new URL(`models/${sex}.json`, import.meta.url))).parts;
    const known = new Set(parts.flatMap((p) => [p.name, p.group]));
    for (const p of parts) if (!["body", "hair"].includes(p.group)) assert.ok(areaOf(p.group), p.group);
    for (const x of LIST) {
      assert.ok(areaOf(x.group), x.id);
      for (const m of Object.keys(x.works)) {
        assert.ok(known.has(m), `${x.id}: ${m}`);
        assert.ok(areaOf(parts.find((p) => p.name === m || p.group === m).group) in areasOf(x), `${x.id}: ${m}`);
      }
    }
  }
});

test("every machine we can show has real exercises, and beginners get theirs first", () => {
  const machines = JSON.parse(readFileSync(new URL("equipment.json", import.meta.url)));
  assert.equal(new Set(machines.map((m) => m.id)).size, machines.length);
  for (const m of machines) for (const id of m.exercises) assert.ok(LIST.some((x) => x.id === id), `${m.id}: ${id}`);
  const find = (id) => machines.find((m) => m.id === id);
  assert.ok(movesOn(find("squat-rack"), { level: 0 }).hard);
  const flat = movesOn(find("flat-bench"), { level: 0 });
  assert.ok(!flat.hard && flat.moves.every((x) => x.level === 0));
});

test("each set aims one step past last time, then asks for more weight", () => {
  const squat = BY_ID["goblet-squat"], push = BY_ID["push-up"], plank = BY_ID.plank, ten = { sets: 3, reps: 10 };
  assert.deepEqual(aim(squat, ten), { goal: 10, secs: false, heavier: false, ghost: 0 });
  assert.deepEqual(aim(squat, ten, 10), { goal: 11, secs: false, heavier: false, ghost: 10 });
  assert.equal(aim(squat, ten, 4).goal, 10);
  assert.deepEqual(aim(squat, ten, 15), { goal: 10, secs: false, heavier: true, ghost: 0 });
  assert.deepEqual(aim(push, ten, 15), { goal: 15, secs: false, heavier: false, ghost: 0 });
  assert.equal(aim(plank, { sets: 3, reps: 0, secs: 30 }, 30).goal, 35);
});

test("every rep inks in the muscles it works, and taking reps back removes the ink", () => {
  const ink = addInk({}, BY_ID["push-up"], 10);
  assert.ok(ink.chest === 10 && ink.triceps > 0 && ink.triceps < 10 && !("quads" in ink));
  assert.deepEqual(Object.values(addInk(ink, BY_ID["push-up"], -99)).filter(Boolean), []);
  assert.equal(addInk({}, BY_ID.plank, 30).core, 10);
  assert.deepEqual([undefined, 0, 30, 60, 150, 240, 600, 1200, 5000].map((n) => drawn(n)), [0, 0, 0.125, 0.25, 0.375, 0.5, 0.75, 1, 1]);
  assert.equal(drawn(inkFrom({ "push-up": 2, "bench-press": 0, "old-id": 9 }).chest), 0.25);
});

test("a plan from the backend is checked before it is used", () => {
  const good = (id, target = "8 reps", sets = 4) => ({ id, name: "x", cue: "y", sets, target });
  const plan = fromPlans([[good("push-up"), good("bench-press")], [good("goblet-squat"), good("push-up")], [good("plank", "40 sec")]], { level: 0 });
  assert.deepEqual(plan.ids, ["push-up", "goblet-squat", "plank"]);
  assert.deepEqual(plan.doses.plank, { sets: 4, reps: 0, secs: 40 });
  assert.deepEqual(fromPlans([[good("push-up", "900 reps"), good("plank", "8 reps"), good("goblet-squat", "8 reps", 99)]], { level: 0 }).doses, {});
  for (const bad of [[], [null], [{ error: "x" }], [[good("made-up")]], [[null, "x", 3]]]) assert.equal(fromPlans(bad, { level: 2 }), null);
});

test("the coach is friendly first and strict only for the last reps", () => {
  const set = (goal, secs) => Array.from({ length: goal }, (_, i) => coachMoment(i + 1, { goal, secs }));
  const said = (goal, secs) => set(goal, secs).map((m) => m?.say ?? "-").join(" ");
  assert.equal(said(10), "- - - - half - three two one there");
  assert.equal(said(6), "- - three two one there");
  assert.equal(said(1), "there");
  assert.equal(said(20, true), "- - - - - - - - - ten - - - - five - - - - praise");
  assert.deepEqual(set(10).map((m) => !!m?.strict).lastIndexOf(false), 9);
  assert.equal(set(10).filter((m) => m?.strict).length, 3);
  for (const goal of [5, 9, 15, 30]) for (const m of [...set(goal), ...set(goal, true)]) assert.ok(!m || COACH[m.say]);
});

test("the figure learns your pace from how long a set took", () => {
  assert.equal(paceOf(4.5, 62, 10), 6);
  assert.equal(paceOf(4.5, 27, 10), 2.5);
  assert.equal(paceOf(4.5, 3, 10), 4.5); // tapped by mistake
  assert.equal(paceOf(4.5, 400, 10), 4.5); // put the phone away
  assert.equal(paceOf(4.5, 30, 0), 4.5);
});

test("a full bar moves you up a level", () => {
  assert.deepEqual(progress(7), { level: 1, loaded: 7 });
  assert.deepEqual(progress(8), { level: 2, loaded: 0 });
});

test("the week runs Monday to Sunday", () => {
  const days = ["2026-12-20", "2026-12-21", "2026-12-25"];
  assert.equal(daysThisWeek(days, new Date(2026, 11, 25)), 2);
  assert.equal(daysThisWeek(days, new Date(2026, 11, 28)), 0);
});

test("a streak survives until the day is over", () => {
  const days = ["2026-12-23", "2026-12-24"];
  assert.equal(streak(days, new Date(2026, 11, 25, 9)), 2);
  assert.equal(streak([...days, "2026-12-25"], new Date(2026, 11, 25, 9)), 3);
  assert.equal(streak(days, new Date(2026, 11, 26)), 0);
});

test("trained muscles fade over a week", () => {
  assert.equal(glow("2026-12-25", new Date(2026, 11, 25, 22)), 1);
  assert.equal(glow("2026-12-18", new Date(2026, 11, 25)), 0);
});

test("the home screen knows what today is about", () => {
  // Saturday noon and evening
  const noon = new Date(2026, 11, 26, 12), night = new Date(2026, 11, 26, 20), today = "2026-12-26", before = "2026-12-25";
  const on = (day, ...keys) => Object.fromEntries(keys.flatMap((k) => ROUTINES[k].areas).map((a) => [a, day]));
  const plan = (days, state, now = noon) => { const { next, last, mood } = dayPlan({ days }, state, now); return [mood, next, last]; };
  assert.deepEqual(plan(3, {}), ["first", "legs", undefined]);
  assert.deepEqual(plan(3, { lit: on(today, "legs") }), ["done", "chest", "legs"]);
  assert.deepEqual(plan(3, { lit: { ...on("2026-12-24", "legs"), ...on(before, "chest") } }), ["done", "back", "chest"]);
  assert.deepEqual(plan(4, { lit: { ...on("2026-12-22", "legs"), ...on("2026-12-23", "chest"), ...on("2026-12-24", "back"), ...on(before, "shoulders") } }), ["done", "legs", "shoulders"]);
  assert.deepEqual(plan(2, { lit: on(before, "full") }), ["next", "full", "full"]);
  // Half a workout doesn't count as done
  assert.deepEqual(plan(3, { lit: { quads: before } }), ["next", "chest", undefined]);
  assert.equal(plan(3, { lit: on("2026-12-10", "legs") })[0], "back");
  assert.equal(plan(3, { lit: on(before, "legs"), trainedDays: ["2026-12-21", "2026-12-23", before] })[0], "rest");
  // A week of five ends with the full body, and starts over on Monday
  const four = { lit: { ...on("2026-12-22", "legs"), ...on("2026-12-23", "chest"), ...on("2026-12-24", "back"), ...on(before, "shoulders") }, trainedDays: ["2026-12-22", "2026-12-23", "2026-12-24", before] };
  assert.deepEqual(plan(5, four), ["done", "full", "shoulders"]);
  assert.equal(plan(5, four, new Date(2026, 11, 28, 12))[1], "legs");
  // A streak is only at risk in the evening, and only until something is done
  assert.equal(plan(3, { days: [before] }, night)[0], "risk");
  assert.equal(plan(3, { days: [before] })[0], "first");
  assert.equal(plan(3, { days: [before, today] }, night)[0], "first");
  assert.equal(plan(3, {}, night)[0], "first");
});
