// Writes exercises.json, the backend's copy of the exercise list. Run after changing frontend/exercises.js: node backend/export.mjs
// With --print it only prints, so the tests can tell when the copy is out of date.
import { writeFileSync } from "node:fs";
import { AREAS, KIT, LIST, areaOf } from "../frontend/plan.js";

const muscles = Object.keys(AREAS);
const text = JSON.stringify({ muscles, equipment: Object.keys(KIT), exercises: LIST.map(({ id, name, group, level, gear, cues, hold, works, needs, home }) => ({ id, name, muscle: areaOf(group), level, gear, cues, hold: hold ?? 0, works: Object.keys(works), needs, home: !!home })) }, null, 1) + "\n";
if (process.argv.includes("--print")) process.stdout.write(text);
else writeFileSync(new URL("exercises.json", import.meta.url), text);
