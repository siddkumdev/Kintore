import { LIST, BY_ID, KIT } from "./exercises.js";

// The muscles people pick, and the figure's muscle groups that belong to each
export const AREAS = {
  chest: ["chest"], shoulders: ["shoulders"], biceps: ["biceps"], triceps: ["triceps"], forearms: ["forearms"], core: ["abs", "obliques"],
  back: ["lats", "upper back", "traps", "lower back", "neck"], glutes: ["glutes"], quads: ["quads", "adductors"], hamstrings: ["hamstrings"], calves: ["calves", "shins"],
};
export const areaOf = (group) => Object.keys(AREAS).find((a) => AREAS[a].includes(group)) ?? null;

export const ROUTINES = {
  legs: { name: "Leg day", areas: ["quads", "hamstrings", "glutes", "calves"] },
  chest: { name: "Chest day", areas: ["chest", "triceps"] },
  back: { name: "Back day", areas: ["back", "biceps"] },
  shoulders: { name: "Shoulders and core", areas: ["shoulders", "core"] },
  full: { name: "Full body", areas: ["quads", "chest", "back", "shoulders", "core"] },
};

// An example week for each number of training days
export const WEEKS = { 2: ["full", "full"], 3: ["legs", "chest", "back"], 4: ["legs", "chest", "back", "shoulders"], 5: ["legs", "chest", "back", "shoulders", "full"] };

const SCHEME = { strength: { sets: 4, reps: 6 }, muscle: { sets: 3, reps: 10 }, fitness: { sets: 2, reps: 15 } };
export const DEFAULT_PROFILE = { body: "male", level: 0, days: 3, goal: "fitness", place: "gym", own: [] };

// kit: what the user can train with. Null for a full gym, or a list of KIT keys, empty for no equipment.
// An adjustable bench also lies flat. People in a gym don't need the stand-ins made for home.
export const canDo = (x, kit) =>
  kit ? x.needs.every((n) => n.split("|").some((k) => kit.includes(k) || (k === "bench" && kit.includes("incline")))) : !x.home;
const suits = (x, { level, kit }) => x.level <= level && canDo(x, kit);

export const dose = (x, goal) => ({ ...SCHEME[goal], ...(x.hold && { reps: 0, secs: x.hold }) });

// Seconds per rep for the next set, from how long the last one really took. About 2 of those seconds go on putting the weight down.
export function paceOf(before, took, reps) {
  const own = (took - 2) / reps;
  // Far off the old pace means a mistaken tap or a long break
  return own >= before / 3 && own <= before * 2.5 ? Math.round(own * 10) / 10 : before;
}

// What to aim for in a set. One rep (or 5 seconds) more than last time, up to 5 steps over the plan.
// After that, weighted exercises start over with a little more weight.
export function aim(x, dose, last) {
  const secs = !!dose.secs, base = secs ? dose.secs : dose.reps, step = secs ? 5 : 1, top = base + 5 * step;
  const heavier = last >= top && /Barbell|Dumbbell|Kettlebell|Machine|Cable/.test(x.gear);
  const goal = !last || heavier ? base : Math.min(Math.max(last + step, base), top);
  return { goal, secs, heavier, ghost: last > 0 && last < goal ? last : 0 };
}

export const REST = { strength: 90, muscle: 60, fitness: 45 };

// Progress is a drawing of the body: every rep adds a line of ink to the muscles it works. A rough guess, made to be fun to watch.
// Some exercises name a single muscle, such as pec_upper, instead of its group
const PARTS = { pec: "chest", delt: "shoulders", brachialis: "biceps", serratus: "core", abs: "core", trap: "back", glute: "glutes", tfl: "glutes", rectus: "quads" };
export function areasOf(x) {
  const out = {};
  for (const [name, hard] of Object.entries(x.works)) {
    const area = areaOf(name) ?? PARTS[name.split("_")[0]];
    out[area] = Math.max(out[area] ?? 0, hard);
  }
  return out;
}
// Adds the lines for some reps, or takes them back if `reps` is negative. Three seconds of holding count as one rep.
export function addInk(ink, x, reps) {
  for (const [area, hard] of Object.entries(areasOf(x))) ink[area] = Math.max(0, (ink[area] ?? 0) + (reps * hard) / (x.hold ? 3 : 1));
  return ink;
}
// How much of a muscle is drawn, 0 to 1. The first workout draws about a quarter, the rest takes about ten more.
const QUARTERS = [0, 60, 240, 600, 1200];
export function drawn(lines = 0) {
  const i = QUARTERS.findLastIndex((n) => lines >= n);
  return i === 4 ? 1 : (i + (lines - QUARTERS[i]) / (QUARTERS[i + 1] - QUARTERS[i])) / 4;
}
// For people who trained before there was a drawing: about 30 reps for every exercise they finished
export const inkFrom = (learned) => Object.entries(learned).reduce((ink, [id, times]) => BY_ID[id] ? addInk(ink, BY_ID[id], times * (BY_ID[id].hold ? 90 : 30)) : ink, {});

// Turns the backend's plans, one list per muscle, into a workout. Drops anything the app can't show, that is too hard or that needs other equipment.
// Null if too little is left.
export function fromPlans(lists, profile) {
  const ids = [], doses = {};
  for (let i = 0; i < 3; i++) for (const list of lists) {
    const e = Array.isArray(list) ? list[i] : null, x = e && BY_ID[e.id], [, n, unit] = /^(\d+) (reps|sec)$/.exec(e?.target) ?? [];
    if (!x || !suits(x, profile) || ids.includes(x.id) || ids.length >= 5) continue;
    ids.push(x.id);
    const count = +n, ok = Number.isInteger(e.sets) && e.sets >= 1 && e.sets <= 6 && (unit === "sec" ? !!x.hold && count >= 5 && count <= 120 : unit === "reps" && !x.hold && count >= 1 && count <= 30);
    if (ok) doses[x.id] = { sets: e.sets, ...(unit === "sec" ? { reps: 0, secs: count } : { reps: count }) };
  }
  return ids.length >= 3 ? { ids, doses } : null;
}

// Every exercise at the user's level that they have the equipment for
export const forUser = (profile) => LIST.filter((x) => suits(x, profile));

// The ones for one muscle. New ones come first, then harder ones, then the ones that use the user's equipment.
export const forArea = (profile, area, done = {}) =>
  forUser(profile).filter((x) => areaOf(x.group) === area)
    .sort((a, b) => (done[a.id] ?? 0) - (done[b.id] ?? 0) || b.level - a.level || !!b.needs.length - !!a.needs.length);

// The backend's Sarvam plan replaces this and returns the same shape
export const planFor = (profile, area, done) =>
  forArea(profile, area, done).slice(0, 3).map((x) => {
    const { sets, reps, secs } = dose(x, profile.goal);
    return { id: x.id, name: x.name, cue: x.cues.join(" "), sets, target: secs ? `${secs} sec` : `${reps} reps` };
  });

// Up to five exercises, taking turns between the routine's muscles
export function routineFor(profile, areas, done) {
  const lists = areas.map((a) => forArea(profile, a, done)), out = [];
  for (let i = 0; lists.some((l) => l[i]); i++) out.push(...lists.flatMap((l) => l[i] ?? []));
  return out.slice(0, 5).map((x) => x.id);
}

// What to show on a machine: moves at the user's level, or the harder ones if there is nothing else
export function movesOn(machine, { level }) {
  const all = machine.exercises.map((id) => BY_ID[id]), fit = all.filter((x) => x.level <= level);
  return { moves: fit.length ? fit : all, hard: !fit.length };
}

// One exercise a day to learn, the same all day. Null once the user knows everything they can do.
export function moveOfTheDay(profile, learned, day) {
  const all = forUser(profile);
  const seed = [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return all.map((_, i) => all[(seed + i) % all.length]).find((x) => !(x.id in learned)) ?? null;
}

export const PLATES_PER_BAR = 8;
export const progress = (plates) => ({ level: Math.floor(plates / PLATES_PER_BAR) + 1, loaded: plates % PLATES_PER_BAR });

// Local YYYY-MM-DD, so a late-night workout counts for the day it happened
export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const back = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);

export function daysThisWeek(days, now = new Date()) {
  const monday = dayKey(back(now, (now.getDay() + 6) % 7));
  return days.filter((d) => d >= monday && d <= dayKey(now)).length;
}

// Days in a row. Today only counts once something is done, but doesn't break the streak before that.
export function streak(days, now = new Date()) {
  const set = new Set(days);
  let n = set.has(dayKey(now)) ? 1 : 0;
  for (let i = 1; set.has(dayKey(back(now, i))); i++) n++;
  return n;
}

// How bright a muscle still glows after training it: full today, gone after a week
export const glow = (day, now = new Date()) => {
  const age = Math.round((back(now, 0) - new Date(`${day}T00:00`)) / 864e5);
  return Math.max(0, 1 - age / 7);
};

// What today is about, for the home screen. `next` is the workout whose muscles rested longest, `last` the one just finished.
export function dayPlan({ days: goal }, { lit = {}, days = [], trainedDays = [] }, now = new Date()) {
  const rested = (k) => ROUTINES[k].areas.map((a) => lit[a] ?? "").sort().at(-1);
  const done = daysThisWeek(trainedDays, now);
  // Full body never has the most rested muscles, so in a 5-day week it's simply the last day
  const next = goal === 5 && done === 4 ? "full" : WEEKS[goal].reduce((a, b) => (rested(b) < rested(a) ? b : a));
  const latest = Object.values(lit).sort().at(-1);
  // Full body first, because it includes every muscle of a shoulder day
  const last = latest && Object.keys(ROUTINES).reverse().find((k) => ROUTINES[k].areas.every((a) => lit[a] === latest));
  const mood = now.getHours() >= 18 && streak(days, now) && !days.includes(dayKey(now)) ? "risk"
    : done >= goal ? "rest"
    : !latest ? "first"
    : !glow(latest, now) ? "back"
    : last && last !== next ? "done" : "next";
  return { next, last, mood };
}

export { LIST, BY_ID, KIT };
