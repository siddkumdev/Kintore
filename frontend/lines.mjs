// Prints every English line the app can show, for backend translation: node lines.mjs
import { readFileSync } from "node:fs";
import { COACH } from "./coach.js";
import { KIT, LIST, ROUTINES } from "./plan.js";

const machines = JSON.parse(readFileSync(new URL("equipment.json", import.meta.url), "utf8")).map((m) => m.name);

const code = readFileSync(new URL("app.js", import.meta.url), "utf8");
const shown = [...code.matchAll(/"((?:[A-Z{][^"\n]*[a-z][^"\n]*)|day streak|days in a row)"/g)].map((m) => m[1])
  .filter((l) => !/^(Content-Type|POST|M[\d ]|Noto|Enter)/.test(l) && !/[<>$]/.test(l) && !["NotAllowedError", "Kintore"].includes(l));
console.log(JSON.stringify([...new Set([...shown, ...Object.values(ROUTINES).map((r) => r.name), ...Object.values(COACH).flat(), ...machines, ...Object.values(KIT), ...LIST.flatMap((x) => [x.name, x.gear, ...x.cues])])]));
