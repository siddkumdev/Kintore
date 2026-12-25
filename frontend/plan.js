import { LIST, BY_ID } from "./exercises.js";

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

const SCHEME = { strength: { sets: 4, reps: 6 }, muscle: { sets: 3, reps: 10 }, fitness: { sets: 2, reps: 15 } };
export const DEFAULT_PROFILE = { body: "male", level: 0, days: 3, goal: "fitness" };

export const dose = (x, goal) => ({ ...SCHEME[goal], ...(x.hold && { reps: 0, secs: x.hold }) });

// Exercises for one muscle that suit the user, the ones they haven't done yet first
export const forArea = ({ level }, area, done = {}) =>
  LIST.filter((x) => areaOf(x.group) === area && x.level <= level)
    .sort((a, b) => (done[a.id] ?? 0) - (done[b.id] ?? 0) || b.level - a.level);

// The backend's Sarvam plan replaces this and returns the same shape
export const planFor = (profile, area, done) =>
  forArea(profile, area, done).slice(0, 3).map((x) => {
    const { sets, reps, secs } = dose(x, profile.goal);
    return { id: x.id, name: x.name, cue: x.cues.join(" "), sets, target: secs ? `${secs} sec` : `${reps} reps` };
  });

// Five exercises, taking turns between the routine's muscles
export function routineFor(profile, areas, done) {
  const lists = areas.map((a) => forArea(profile, a, done)), out = [];
  for (let i = 0; out.length < 5; i++) out.push(lists[i % lists.length][Math.floor(i / lists.length)]);
  return out.map((x) => x.id);
}

// What to show on a machine: moves at the user's level, or the harder ones if there is nothing else
export function movesOn(machine, { level }) {
  const all = machine.exercises.map((id) => BY_ID[id]), fit = all.filter((x) => x.level <= level);
  return { moves: fit.length ? fit : all, hard: !fit.length };
}

// One exercise a day to learn, the same all day. Null once the user knows everything at their level.
export function moveOfTheDay({ level }, learned, day) {
  const all = LIST.filter((x) => x.level <= level);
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

export { LIST, BY_ID };
