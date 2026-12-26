import { LIST, BY_ID, KIT, AREAS, ROUTINES, WEEKS, RANKS, REST, aim, paceOf, rankOf, fromPlans, DEFAULT_PROFILE, PLATES_PER_BAR, areaOf, canDo, forUser, forArea, routineFor, movesOn, moveOfTheDay, dose, progress, dayKey, daysThisWeek, streak, glow, dayPlan } from "./plan.js";
import { LANGUAGES, setLanguage, t } from "./lang.js";
import { speak, hush, talking } from "./voice.js";
import { COACH, coachMoment } from "./coach.js";
import { Stage } from "./stage.js";
import { morph } from "./morph.js";

const $ = (q) => document.querySelector(q);
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const html = String.raw;

// shortcut: progress lives in this browser only, move it to the backend when users need accounts
const state = { profile: null, language: "en", plates: 0, days: [], learned: {}, lit: {}, routines: [], ...JSON.parse(localStorage.getItem("kintore") ?? "{}") };
const save = () => localStorage.setItem("kintore", JSON.stringify(state));
// Adds `kit`, what they can train with right now. `own` remembers the home equipment while they are at a gym.
const fit = (answers) => { const p = { ...DEFAULT_PROFILE, ...answers }; return { ...p, kit: { none: [], home: p.own }[p.place] ?? null }; };
const me = () => fit(state.profile);
const today = () => dayKey(new Date());
const isNew = (id) => !(id in state.learned);

const PLACES = { gym: "Full gym", home: "Some equipment", none: "No equipment" };
const LEVELS = ["Beginner", "Under a year", "A year or more"];
const AREA_NAMES = { chest: "Chest", shoulders: "Shoulders", biceps: "Biceps", triceps: "Triceps", forearms: "Forearms", core: "Core", back: "Back", glutes: "Glutes", quads: "Quads", hamstrings: "Hamstrings", calves: "Calves" };
// Where the camera looks when a muscle is picked
const LOOK = {
  chest: [0, 1.3], shoulders: [20, 1.35], biceps: [15, 1.25], triceps: [160, 1.25], forearms: [15, 1.05], core: [0, 1.1],
  back: [180, 1.25], glutes: [180, 0.9], quads: [10, 0.75], hamstrings: [175, 0.7], calves: [165, 0.4],
};
const ICONS = {
  play: '<path d="M8 5v14l11-7z"/>', plus: '<path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/>', back: '<path d="M15 5l1.5 1.5L11 12l5.5 5.5L15 19l-7-7z"/>',
  user: '<path d="M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5z"/>',
  gear: '<path d="M4 6h9v2H4zm13 0h3v2h-3zM4 16h3v2H4zm7 0h9v2h-9zM14 4h2v6h-2zM8 14h2v6H8z"/>',
  camera: '<path d="M9 4l-1.5 2H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V8a2 2 0 00-2-2h-3.5L15 4zm3 4.5a4.5 4.5 0 110 9 4.5 4.5 0 010-9z"/>',
  list: '<path d="M4 6h3v3H4zm5 0h11v3H9zM4 14h3v3H4zm5 0h11v3H9z"/>',
  turn: '<path d="M12 5V2L7 6l5 4V7a5 5 0 11-5 5H5a7 7 0 107-7z"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

const stage = new Stage($("#view"), { body: "#39423a", muscle: "#6c786f", neon: "#b4ff2b", peak: "#ff6a2b" });
if (location.hash === "#debug") window.stage = stage;

const go = (path) => { location.hash = `#/${path}`; };
const link = (path, body, cls = "") => `<a href="#/${path}" class="${cls}">${body}</a>`;
const row = (x, extra = "") => html`<b>${t(x.name)}${isNew(x.id) ? `<em>${t("New")}</em>` : ""}</b><small>${t(x.gear)}${extra}</small>`;
const doseOf = (x, r = routine) => r.doses?.[x.id] ?? dose(x, me().goal);
const amount = (x, r) => { const d = doseOf(x, r); return `${d.sets} × ${d.secs ? t("{n} sec", { n: d.secs }) : t("{n} reps", { n: d.reps })}`; };

function learn(id) {
  if (isNew(id)) { state.learned[id] = 0; state.learnedOn = today(); markToday(); save(); }
  go("");
}

// Any training or learning today keeps the streak
function markToday() { state.days = [...new Set([...state.days, today()])]; }

function litMuscles(picked) {
  const out = {};
  for (const [area, day] of Object.entries(state.lit)) for (const g of AREAS[area] ?? []) out[g] = 0.06 + 0.2 * glow(day);
  for (const [area, day] of Object.entries(state.lit)) if (!glow(day)) for (const g of AREAS[area] ?? []) out[g] = 0;
  for (const g of AREAS[picked] ?? []) out[g] = 1;
  return out;
}

const bar = () => {
  const { level, loaded } = progress(state.plates);
  return html`<span class="plates" role="img" aria-label="${t("{n} of {of} plates to the next level", { n: loaded, of: PLATES_PER_BAR })}">${Array.from({ length: PLATES_PER_BAR }, (_, i) => `<i class="${i < loaded ? "on" : ""}"></i>`).join("")}</span><b>${t("Level {n}", { n: level })}</b>`;
};
const ranks = () => Object.fromEntries(Object.keys(AREAS).map((a) => [a, rankOf(a, state.learned).index]));
const rankLine = (area) => {
  const { index, name, have, next } = rankOf(area, state.learned);
  return html`<div class="rank"><span class="pips" aria-hidden="true">${RANKS.slice(1).map((_, i) => `<i class="${i < index ? "on" : ""}"></i>`).join("")}</span><b>${t(name)}</b>${next ? `<small>${t("{n} more to reach {rank}", { n: next[1] - have, rank: t(next[0]) })}</small>` : ""}</div>`;
};
const heading = (title, back = "") => html`${link(back, `${icon("back")}<span class="sr">${t("Go back")}</span>`, "round")}<h1>${title}</h1>`;

// Each screen fills the header and panel. `figure: false` hides the 3D body.
let routine = { name: "", ids: [] }, run = null, machines, photo = null, draft = { name: "", ids: [] };

// How the body stands on the home screen. The back shows best with the arms up.
const POWER = { hip: [0, 0.945, 0], leg: { a: [0.22, 0.085, -0.02], pole: [0.4, 0, 1], out: 20 }, head: -4, arm: { u: [0.42, -1, -0.08], f: [0, 0, 1], e: 34, thumb: [-0.3, 0, 1], curl: 0.9 } };
const FLEX = { ...POWER, head: 0, arm: { u: [1, 0.22, 0], f: [-0.15, 1, 0.1], e: 112, thumb: [-1, 0, 0], curl: 1 } };
// The colour says how today is going: go train, hurry, or rest
const MOODS = { risk: "#ff6a2b", rest: "#dfe6dc" };

// The setup questions. While onboarding, the figure acts out each answer and `note` says what it changes.
const WHOLE = { yaw: 14, tilt: 4, dist: 3.95, look: [0, 0.93, 0] };
const QUESTIONS = [
  {
    key: "body", ask: "Which body should we show?", options: [["male", "Male"], ["female", "Female"]],
    note: () => t("This only changes the figure you see."),
    show: async (v) => { figure(null, WHOLE); if (await loadBody(v)) rise(); },
  },
  {
    key: "level", ask: "How long have you been training?", options: LEVELS.map((l, i) => [i, l]),
    note: (v) => t(["We'll start with simple moves and explain each one.", "We'll mix in harder moves you haven't tried.", "You get every move we have, even the hardest."][v]),
    show: (v) => figure(BY_ID[["bodyweight-squat", "kettlebell-swing", "pull-up"][v]]),
  },
  {
    key: "place", ask: "What can you train with?", options: Object.entries(PLACES),
    note: (v) => `${t("{n} moves for you, covering every muscle.", { n: forUser(fit(setup)).length })} ${v === "gym" ? "" : t("Some use a chair, a wall, a step or a towel.")}`,
    show: (v) => figure(BY_ID[{ gym: "lat-pulldown", home: "goblet-squat", none: "push-up" }[v]]),
  },
  {
    key: "days", ask: "How many days a week?", options: [2, 3, 4, 5].map((n) => [n, n]),
    note: (v) => `${t("Your week could be:")} ${WEEKS[v].map((k) => t(ROUTINES[k].name)).join(" · ")}`,
    show: (v) => { figure(null, WHOLE); lightUp(WEEKS[v].map((k) => ROUTINES[k].areas)); },
  },
  {
    key: "goal", ask: "What do you want most?", options: [["strength", "Get stronger"], ["muscle", "Build muscle"], ["fitness", "Get fitter"]],
    note: (v) => { const d = dose({}, v); return t("{n} sets of {m} reps, with {s} seconds of rest.", { n: d.sets, m: d.reps, s: REST[v] }); },
    show: (v) => figure(v === "fitness" ? BY_ID["jumping-jack"] : forArea(fit(setup), { strength: "quads", muscle: "biceps" }[v])[0]),
  },
];
const valueOf = (q, picked) => q.options.find(([v]) => String(v) === picked)[0];
const choices = (q, now) => q.options.map(([v, label]) => `<label class="chip"><input type="radio" name="${q.key}" value="${v}" required ${now === v ? "checked" : ""}><span>${typeof label === "number" ? label : t(label)}</span></label>`).join("");
// The home equipment, shown under the question about it
const kitPicks = ({ place, own }) => html`<div id="kit" role="group" aria-label="${t("What do you have?")}" ${place === "home" ? "" : "hidden"}>${Object.entries(KIT).map(([k, name]) => `<label class="chip"><input type="checkbox" name="own" value="${k}" ${own.includes(k) ? "checked" : ""}><span>${t(name)}</span></label>`).join("")}</div>`;
const setup = {};

const SCREENS = {
  // welcome: hello and language. welcome/1 to welcome/5: one question each
  welcome(arg) {
    if (state.profile) return go("");
    const open = QUESTIONS.findIndex((q) => !(q.key in setup)), step = Math.min(+arg || 0, open < 0 ? QUESTIONS.length : open + 1);
    if (!step) {
      figure(null, WHOLE);
      lightUp(FRONT, 350);
      const pick = (code) => async () => {
        state.language = code;
        save();
        await setLanguage(code);
        await render();
        $(".moves [aria-pressed=true]")?.focus();
      };
      return {
        top: "<h1>Kintore</h1>",
        panel: html`<h2>${t("Learn a new move every day")}</h2><p class="note">${t("Five quick questions, then your coach is ready.")}</p>
          <div class="moves" role="group" aria-label="${t("Language")}">${Object.entries(LANGUAGES).map(([k, n]) => `<button data-do="${k}" lang="${k}" aria-pressed="${state.language === k}">${n}</button>`).join("")}</div>
          ${link("welcome/1", t("Get started"), "button main")}`,
        do: Object.fromEntries(Object.keys(LANGUAGES).map((k) => [k, pick(k)])),
      };
    }
    const q = QUESTIONS[step - 1], done = q.key in setup;
    if (done) q.show(setup[q.key]);
    else figure(null, WHOLE);
    return {
      top: html`${link(`welcome/${step - 1}`, `${icon("back")}<span class="sr">${t("Go back")}</span>`, "round")}<span class="steps" role="img" aria-label="${t("Question {n} of {of}", { n: step, of: QUESTIONS.length })}">${QUESTIONS.map((_, i) => `<i class="${i < step ? "on" : ""}"></i>`).join("")}</span>`,
      panel: html`<fieldset class="tiles"><legend>${t(q.ask)}</legend>${choices(q, setup[q.key])}</fieldset>${q.key === "place" ? kitPicks(fit(setup)) : ""}
        <p class="note" role="status">${done ? q.note(setup[q.key]) : ""}</p><button class="main" data-do="next" ${done ? "" : "disabled"}>${t("Next")}</button>`,
      change: (e) => {
        if (e.target.name === "own") {
          setup.own = [...$("#kit").querySelectorAll(":checked")].map((i) => i.value);
          if (e.target.checked) figure(LIST.find((x) => x.needs.at(-1) === e.target.value));
        } else q.show((setup[q.key] = valueOf(q, e.target.value)));
        const v = setup[q.key];
        if (q.key === "place") $("#kit").hidden = v !== "home";
        $("#panel .note").textContent = q.note(v);
        $("[data-do=next]").disabled = false;
        navigator.vibrate?.(15);
      },
      do: {
        next: () => {
          if (step < QUESTIONS.length) return go(`welcome/${step + 1}`);
          state.profile = { ...setup };
          save();
          go("ready");
        },
      },
    };
  },

  ready() {
    const move = moveOfTheDay(me(), state.learned, today());
    figure(null, WHOLE);
    lightUp(FRONT, 200);
    return {
      top: html`<h1>${t("Your coach is ready")}</h1>`,
      panel: html`<div class="stack">${move ? link(`learn/${move.id}`, `<small>${t("Learn your first move and start a streak")}</small><b>${t(move.name)}</b><small>${t(move.gear)}</small>${icon("play")}`, "card daily") : ""}${link("", t("Show my body map"), "plain")}</div>`,
    };
  },

  home() {
    const p = me(), { next, last, mood } = dayPlan(p, state), { areas, name } = ROUTINES[next], colour = MOODS[mood] ?? "#b4ff2b";
    const move = state.learnedOn !== today() && moveOfTheDay(p, state.learned, today()), n = streak(state.days), known = Object.keys(state.learned).length;
    const [lead, say] = {
      first: [t("First up:"), t(name)], done: [t("{workout} done.", { workout: t(ROUTINES[last ?? next].name) }), t("{workout} is next.", { workout: t(name) })], next: ["", t("{workout} is next.", { workout: t(name) })],
      back: [t("Welcome back."), t("{workout} is next.", { workout: t(name) })], rest: [t("Week done."), t("Enjoy your rest.")], risk: ["", t("One move saves your streak.")],
    }[mood];
    const ids = routineFor(p, areas, state.learned);
    const card = (path, title, more, main) => link(path, `${icon("play")}<span><b>${title}</b><small>${more}</small></span>`, main ? "main" : "");
    const train = (main) => html`<div class="go">${card(`mode/${next}`, t("Start workout"), `${MOODS[mood] ? `${t(name)} · ` : ""}${t("{n} exercises, {m} new to you", { n: ids.length, m: ids.filter(isNew).length })}`, main)}${link("start", `${icon("list")}<span class="sr">${t("Pick a workout")}</span>`)}</div>`;
    const novel = (main) => move ? card(`learn/${move.id}`, t(move.name), t("Today's new move"), main) : `<p class="note">${t(state.learnedOn === today() ? "Learned. Come back tomorrow for the next one." : "You know every move at your level.")} ${t("{n} of {of} moves learned", { n: known, of: LIST.length })}</p>`;
    // On a rest day, or when the streak is about to end, one new move matters more than a workout
    const learnFirst = move && MOODS[mood], lit = learnFirst ? [areaOf(move.group)] : areas, [yaw, y] = LOOK[lit[0]];
    figure(null, { yaw: yaw + 14, tilt: -7 }, { rim: colour, pose: lit[0] === "back" ? FLEX : POWER });
    target = lit.flatMap((a) => AREAS[a]);
    explore(null);
    document.body.dataset.mood = mood;
    document.body.style.setProperty("--mood", colour);
    $("#rail").innerHTML = [["scan", "camera", "Scan a machine"], ["create", "plus", "Create workout"], ["profile", "user", "Profile"], ["settings", "gear", "Settings"]].map(([path, i, label]) => link(path, `${icon(i)}<span>${t(label)}</span>`)).join("");
    return {
      top: html`<div class="level">${bar()}</div><div class="streak">${n ? `<b>${n}</b> ${t(n === 1 ? "day streak" : "days in a row")}` : t("Start a streak today")}</div>`,
      panel: html`<h1>${lead ? `<span>${lead}</span>` : ""}${say}</h1>
        <nav class="sr" aria-label="${t("Muscles")}">${Object.keys(AREAS).map((a) => link(`muscle/${a}`, t(AREA_NAMES[a]))).join("")}</nav>
        <div class="stack">${learnFirst ? novel(true) + train(false) : train(mood !== "rest") + novel(false)}</div>`,
      after: () => layout(y),
    };
  },

  muscle(area) {
    if (!AREAS[area]) return go("");
    const [yaw, y] = LOOK[area];
    figure(null, { yaw, tilt: 4, dist: 2.5, look: [0, y, 0] });
    stage.light(litMuscles(area));
    const list = forArea(me(), area, state.learned);
    return { top: heading(t(AREA_NAMES[area])), panel: html`${rankLine(area)}<ul class="list">${list.map((x) => `<li>${link(`learn/${x.id}`, row(x))}</li>`).join("")}</ul>` };
  },

  learn(id) {
    const x = BY_ID[id];
    if (!x) return go("");
    figure(x);
    return {
      top: heading(t(x.name), `muscle/${areaOf(x.group)}`),
      panel: html`<ol class="cues">${x.cues.map((c) => `<li>${t(c)}</li>`).join("")}</ol>
        <div class="pair"><button data-do="ask">${t("Ask the coach")}</button><button data-do="learned" class="main">${t(isNew(id) ? "Got it" : "Done")}</button></div>`,
      do: { ask: () => ask(x), learned: () => learn(id) },
    };
  },

  // scan: take a photo. scan/list: pick by name. scan/<id>: the machine, built out of the photo if there is one
  async scan(id) {
    machines ??= await fetch("equipment.json").then((r) => r.json());
    const files = (main) => html`<label class="button file ${main ? "main" : ""}">${t("Take a photo")}<input type="file" accept="image/*" capture="environment" data-photo></label><label class="button file">${t("Choose a photo")}<input type="file" accept="image/*" data-photo></label>`;
    if (id === "list") return {
      figure: false, top: heading(t("Pick your machine"), "scan"),
      panel: html`<ul class="list">${machines.filter((m) => m.exercises.length).map((m) => `<li>${link(`scan/${m.id}`, `<b>${t(m.name)}</b>`)}</li>`).join("")}</ul>`,
    };
    const m = machines.find((x) => x.id === id && x.exercises.length);
    if (!m) {
      photo = null;
      figure(null, { yaw: 14, tilt: 4, dist: 4.5, look: [0, 0.93, 0] });
      return {
        top: heading(t("Scan a machine")),
        panel: html`<p class="note" role="status">${t("Take a photo of one machine and see how to use it.")}</p><div class="pair">${files(true)}</div>${link("scan/list", t("Pick it by name"), "plain")}`,
        change: (e) => e.target.matches("[data-photo]") && e.target.files[0] && scan(e.target.files[0]),
      };
    }
    const { moves, hard } = movesOn(m, me());
    let x = moves[0];
    const body = () => html`${moves.length > 1 ? `<div class="moves">${moves.map((y) => `<button data-do="${y.id}" aria-pressed="${y === x}">${t(y.name)}</button>`).join("")}</div>` : ""}
      ${hard ? `<p class="note">${t("This one is for people with more training. Go very light and ask a trainer to watch.")}</p>` : ""}
      <ol class="cues">${x.cues.map((c) => `<li>${t(c)}</li>`).join("")}</ol>
      <div class="pair">${link("scan/list", t("Not this one?"), "button")}<button class="main" data-do="learned">${t(isNew(x.id) ? "Got it" : "Done")}</button></div>`;
    figure(x);
    const box = $("#photo"), from = photo && box.querySelector("canvas");
    photo = null;
    if (stage.info && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const wrap = $("#stage").classList;
      wrap.add("building");
      const run = () => {
        if (stage.exercise !== x) return;
        morph(stage, from, () => { stage.playing = true; wrap.remove("building"); });
        if (from) { box.className = "full fade"; setTimeout(() => (box.hidden = true), 350); }
      };
      stage.playing = false;
      // The panel changes the stage's size, so measure after it is drawn
      requestAnimationFrame(run);
    }
    return {
      top: heading(t(m.name), "scan"), panel: body(), keepPhoto: !!from,
      do: { ...Object.fromEntries(moves.map((y) => [y.id, () => { x = y; figure(x); $("#stage").classList.remove("building"); $("#panel").innerHTML = body(); }])), learned: () => learn(x.id) },
    };
  },

  start() {
    const p = me();
    const card = (path, name, ids) => link(path, `<b>${name}</b><small>${t("{n} exercises, {m} new to you", { n: ids.length, m: ids.filter(isNew).length })}</small>`, "card");
    return {
      figure: false, top: heading(t("Pick a workout")),
      panel: html`<div class="moves" role="group" aria-label="${t("What can you train with?")}">${Object.entries(PLACES).map(([k, name]) => `<button data-do="${k}" aria-pressed="${p.place === k}">${t(name)}</button>`).join("")}</div>
        ${p.place === "home" ? link("profile/kit", p.own.length ? t("Your equipment: {list}", { list: p.own.map((k) => t(KIT[k])).join(", ") }) : t("Pick your equipment"), "plain") : ""}
        <div class="stack">${state.routines.map((r, i) => card(`mode/my-${i}`, esc(r.name), r.ids)).join("")}
        ${Object.entries(ROUTINES).map(([k, r]) => card(`mode/${k}`, t(r.name), routineFor(p, r.areas, state.learned))).join("")}
        ${link("create", t("Create workout"), "plain")}</div>`,
      do: Object.fromEntries(Object.keys(PLACES).map((k) => [k, async () => {
        state.profile.place = k;
        save();
        await render();
        $(".moves [aria-pressed=true]")?.focus();
      }])),
    };
  },

  async mode(key) {
    const mine = key?.startsWith("my-") && state.routines[+key.slice(3)], preset = ROUTINES[key];
    if (!mine && !preset) return go("start");
    const r = mine ? { ...mine } : { name: t(preset.name), ...((await coachPlan(key, preset)) ?? { ids: routineFor(me(), preset.areas, state.learned) }) };
    const { kit } = me(), short = mine && kit && r.ids.some((id) => !canDo(BY_ID[id], kit));
    const begin = (voice) => () => {
      routine = r;
      run = { voice, at: 0, set: 1, count: 0, sets: [], fresh: 0, beat: new Set(), restEnd: 0, begin: 0, on: false, ranks: ranks() };
      go("train");
    };
    return {
      figure: false, top: heading(esc(r.name), "start"),
      panel: html`${r.doses ? `<p class="note">${t("Picked for you by your AI coach")}</p>` : ""}${short ? `<p class="note">${t("Some of these need equipment you don't have right now.")}</p>` : ""}<ul class="list">${r.ids.map((id) => `<li>${row(BY_ID[id], ` · ${amount(BY_ID[id], r)}`)}</li>`).join("")}</ul>
        <div class="stack"><button class="main" data-do="voice">${t("With voice coach")}</button><button data-do="visual">${t("Visual only")}</button>
        ${mine ? `${link(`create/${key.slice(3)}`, t("Edit workout"), "plain")}<button class="plain" data-do="remove">${t("Delete this workout")}</button>` : ""}</div>`,
      do: { voice: begin(true), visual: begin(false), remove: () => { state.routines.splice(+key.slice(3), 1); save(); go("start"); } },
    };
  },

  train() {
    if (!run) return go("start");
    const x = BY_ID[routine.ids[run.at]], d = doseOf(x), last = state.last?.[x.id]?.[run.set - 1], rest = run.restEnd > 0;
    const a = (run.aim = aim(x, d, last)), units = (n) => t(a.secs ? "{n} sec" : "{n} reps", { n });
    if (stage.exercise !== x) figure(x);
    stage.setGhost(!rest && a.ghost > 0);
    run.count = run.time = 0;
    stage.playing = true;
    stage.pace = a.secs ? null : paceFor(x);
    const top = html`${heading(t(rest ? "Rest" : x.name), "start")}<small>${run.at + 1}/${routine.ids.length}</small>`, set = `${t("Set")} ${run.set}/${d.sets}`;
    if (rest) return {
      top,
      panel: html`<div class="count"><b id="count"></b><span>${t("{n} sec", { n: "" })}</span></div>
        <p class="cue"><small>${t("Next")}</small><br>${t(x.name)}, ${set}</p>
        ${didRow(t("You did"))}
        <div class="pair"><button data-do="more">${t("Add 15 sec")}</button><button class="main" data-do="skip">${t("Skip rest")}</button></div>`,
      do: {
        more: () => (run.restEnd += 15000), skip: endRest,
        less: () => fixCount(-1), plus: () => fixCount(1),
      },
    };
    const cue = t(x.cues[(run.set - 1) % x.cues.length]), nudge = a.heavier ? t("Add a little weight this time.") : a.ghost ? t("Last time: {n}. Beat your ghost.", { n: units(a.ghost) }) : "";
    // Tapped Start: a few seconds to get in position, then the set runs until "Set done"
    if (run.begin) return {
      top,
      panel: html`<div class="count"><b id="count"></b><span id="of">${t("Get in position")}</span><small>${set}</small></div>
        <p class="cue" aria-live="polite">${run.cue}</p>
        ${a.secs ? "" : `<div class="did pace"><span id="pace">${paceText(x)}</span><button data-do="slower">${t("Slower")}</button><button data-do="faster">${t("Faster")}</button></div>`}
        <div class="pair"><button data-do="ask">${t("Ask the coach")}</button><button class="main" data-do="next">${t("Start now")}</button></div>`,
      do: {
        ask: () => ask(x), slower: () => setPace(x, 1.15), faster: () => setPace(x, 1 / 1.15),
        next: () => { if (run.on) nextSet(x, d); else run.begin = Date.now(); },
      },
    };
    const opener = run.set > 1 && run.set === d.sets ? "lastSet" : !run.at && run.set === 1 && "hello";
    tell(opener && line(opener), run.set === 1 && t(x.name), opener !== "lastSet" && `${t("Set")} ${run.set}`, nudge, cue);
    return {
      top,
      panel: html`<div class="count"><b>${a.goal}</b><span>${t(a.secs ? "{n} sec" : "{n} reps", { n: "" })}</span><small>${set}</small></div>
        <p class="cue" aria-live="polite">${(run.cue = `${nudge ? `<strong>${nudge}</strong><br>` : ""}${cue}`)}</p>
        <div class="pair"><button data-do="ask">${t("Ask the coach")}</button><button class="main" data-do="go">${t("Start set")}</button></div>`,
      do: { ask: () => ask(x), go: () => {
        run.begin = Date.now() + 5000;
        if (!talking()) tell(t("Get in position"));
        render();
      } },
    };
  },

  done() {
    if (!run) return go("");
    const areas = [...new Set(routine.ids.map((id) => areaOf(BY_ID[id].group)))], { fresh } = run, count = routine.ids.length;
    const now = ranks(), up = areas.filter((a) => now[a] > run.ranks[a]);
    run = null;
    figure(null, { yaw: 0, tilt: 4, dist: 3.6, look: [0, 0.93, 0] });
    lightUp(areas.map((a) => [a]));
    const bye = COACH.finish[state.plates % COACH.finish.length];
    if (count && state.voiceOn) speak(t(bye), `${state.language}-IN`);
    return {
      top: html`<h1>${t("Workout done")}</h1>`,
      panel: html`<p>${t(bye)}</p><div class="level big">${bar()}</div>${up.map((a) => `<p class="up">${t("{muscle} reached {rank}", { muscle: t(AREA_NAMES[a]), rank: t(RANKS[now[a]][0]) })}</p>`).join("")}<p>${t("Exercises finished: {n}. New to you: {m}.", { n: count, m: fresh })} <span id="beaten">${beaten()}</span></p>${didRow(t("Your last set"))}<p>${t("{n} of {of} days this week", { n: daysThisWeek(state.trainedDays ?? []), of: me().days })}</p><a href="#/" class="button main">${t("See my body")}</a>`,
      do: { less: () => fixCount(-1), plus: () => fixCount(1) },
    };
  },

  // create: a new workout, half-filled ones are kept. create/<number>: change a saved one
  create(arg) {
    const old = arg && state.routines[+arg];
    if (arg && !old) return go("start");
    // Moves they picked stay on the list even if they don't have the equipment right now, or saving would drop them
    const now = old || draft, fits = forUser(me()), shown = LIST.filter((x) => fits.includes(x) || now.ids.includes(x.id));
    const open = now.ids.length ? now.ids.map((id) => areaOf(BY_ID[id].group)) : ["chest"];
    return {
      figure: false, top: old ? heading(t("Edit workout"), `mode/my-${arg}`) : heading(t("Create workout")),
      panel: html`<form class="create" data-submit="save">
        <label>${t("Name")}<input name="name" maxlength="30" required value="${esc(now.name)}" placeholder="${t("Monday push")}"></label>
        ${Object.keys(AREAS).map((a) => `<details ${open.includes(a) ? "open" : ""}><summary>${t(AREA_NAMES[a])}</summary>${shown.filter((x) => areaOf(x.group) === a).map((x) => `<label class="pick"><input type="checkbox" name="id" value="${x.id}" ${now.ids.includes(x.id) ? "checked" : ""}><span>${row(x)}</span></label>`).join("")}</details>`).join("")}
        <p class="error" role="alert"></p><button class="main">${t("Save workout")}</button></form>`,
      change: (e) => { if (!old) { const f = new FormData(e.target.form); draft = { name: f.get("name"), ids: f.getAll("id") }; } },
      do: {
        save: (form) => {
          const ids = form.getAll("id"), name = form.get("name").trim();
          if (!ids.length || !name) return void ($(".error").textContent = t(ids.length ? "Give your workout a name." : "Pick at least one exercise."));
          if (old) state.routines[+arg] = { name, ids };
          else { state.routines.push({ name, ids }); draft = { name: "", ids: [] }; }
          save();
          go(old ? `mode/my-${arg}` : "start");
        },
      },
    };
  },

  profile(arg) {
    const p = me();
    if (arg === "kit") requestAnimationFrame(() => $("#kit")?.scrollIntoView({ block: "center" }));
    return {
      figure: false, top: heading(t("Profile")),
      panel: html`<form data-submit="save">${QUESTIONS.map((q) => `<fieldset><legend>${t(q.ask)}</legend>${choices(q, p[q.key])}${q.key === "place" ? kitPicks(p) : ""}</fieldset>`).join("")}<button class="main">${t("Save")}</button></form>`,
      change: (e) => { if (e.target.name === "place") $("#kit").hidden = e.target.value !== "home"; },
      do: {
        save: async (f) => {
          state.profile = { ...Object.fromEntries(QUESTIONS.map((q) => [q.key, valueOf(q, f.get(q.key))])), own: f.getAll("own") };
          save();
          go(arg === "kit" ? "start" : "");
          await loadBody(me().body);
        },
      },
    };
  },

  settings() {
    return {
      figure: false, top: heading(t("Settings")),
      panel: html`<fieldset><legend>${t("Language")}</legend>${Object.entries(LANGUAGES).map(([k, n]) => `<label class="chip"><input type="radio" name="language" value="${k}" ${state.language === k ? "checked" : ""}><span lang="${k}">${n}</span></label>`).join("")}</fieldset>
        <p class="note">${t("The voice coach uses this language too.")}</p>`,
      change: async (e) => { state.language = e.target.value; save(); await setLanguage(state.language); render(); },
    };
  },
};

// One of the coach's lines for this moment. Changes with every set, so they don't repeat back to back.
const line = (moment) => t(COACH[moment][(run.at + run.set) % COACH[moment].length]);
// Says the parts as sentences, if the voice coach is on
function tell(...parts) {
  if (run.voice) speak(parts.filter(Boolean).map((p) => (/[.!?।]$/.test(p) ? p : `${p}.`)).join(" "), `${state.language}-IN`);
}


function figure(x, view, hero = null) {
  wave++;
  stage.setHero(hero);
  if (stage.info) stage.setExercise(x);
  else stage.exercise = x;
  stage.light({});
  stage.playing = !!x;
  if (view) Object.assign(stage.goal, view);
}

const loadBody = (sex) => stage.load(sex).then(() => true, () => void ($("#tag").textContent = t("The 3D body couldn't load. Check your connection and reload.")));

// Muscles light up one step after another while the body turns to show them. Opening a screen or lighting up again stops it.
const FRONT = [["quads", "calves"], ["core"], ["chest"], ["shoulders"], ["biceps", "forearms"]];
let wave = 0, target = [];

// The biggest type that fits. Words differ a lot in length between languages.
function fitText(el, max, high) {
  let size = max;
  do el.style.fontSize = `${size}px`; while ((el.scrollWidth > el.clientWidth || el.offsetHeight > high) && (size -= 2) > 17);
}
// Home: the headline takes the top, the buttons the bottom, and the body stands between them. `y` is the height of today's muscle.
let focus = 1;
function layout(y = focus) {
  focus = y;
  const box = $("#stage"), h = box.clientHeight, title = $("[data-screen=home] #panel h1");
  if (!title) return;
  const main = $("#panel .main b"), rail = $("#rail");
  fitText(title, 92, h * 0.25);
  if (main) fitText(main, 32, 36);
  const foot = $("#panel .stack").offsetHeight + 16, end = title.offsetTop + title.offsetHeight;
  box.style.setProperty("--foot", `${foot}px`);
  // Only icons where the labels are long or would run into the headline
  rail.classList.remove("bare");
  rail.classList.toggle("bare", rail.offsetTop < end || [...rail.querySelectorAll("span")].some((s) => s.offsetHeight > 32));
  stage.place(end + 14, h - foot, y < 1 ? 1.6 : 1.35, y < 1);
}
window.addEventListener("resize", () => layout());
document.fonts.ready.then(() => layout());

// While a finger is on a muscle, its name takes the headline's place and the buttons fade
function explore(area) {
  const tag = $("#tag");
  stage.light(litMuscles(area), area ? [] : target);
  document.body.classList.toggle("exploring", !!area);
  tag.innerHTML = area ? `${t(AREA_NAMES[area])}<small>${t(rankOf(area, state.learned).name)}</small>` : "";
  if (area) fitText(tag, 92, 200);
}
async function lightUp(steps, every = 650) {
  const mine = ++wave, lit = {};
  stage.light(lit);
  for (const areas of steps) {
    await new Promise((r) => setTimeout(r, every));
    if (mine !== wave) return;
    for (const a of areas) for (const g of AREAS[a]) lit[g] = 1;
    stage.light(lit);
    stage.goal.yaw = LOOK[areas[0]][0];
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(30);
  }
}

// The figure builds itself from the floor up
function rise() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { reveal } = stage.uniforms;
  reveal.value = 0;
  stage.morph = {
    stop() { reveal.value = 99; stage.morph = null; },
    step(dt) { if ((reveal.value += dt * 2.2) > 2.2) this.stop(); },
  };
}

const paceFor = (x) => state.pace?.[x.id] ?? (x.secs ?? 3.6) * 1.25;
const paceText = (x) => t("{n} sec a rep", { n: Math.round(paceFor(x) * 10) / 10 });
function setPace(x, by) {
  state.pace = { ...state.pace, [x.id]: stage.pace = Math.min(Math.max(paceFor(x) * by, 1), 12) };
  $("#pace").textContent = paceText(x);
  save();
}

// The set finished last, which people can still correct
let prev = null;
function nextSet(x, d) {
  const { goal, secs, ghost } = run.aim, took = (Date.now() - run.begin) / 1000;
  if (took < 1) return; // a double tap on Start
  // Whoever taps "Set done" has done the set. Our own count is an estimate, so it only matters when they stop early.
  const reps = !secs && run.count >= goal / 2 ? goal : run.count;
  run.sets[run.set - 1] = reps;
  prev = { x, sets: run.sets, i: run.set - 1, secs, ghost, took, before: paceFor(x), beat: run.beat, key: `${run.at}/${run.set}` };
  learnFrom(prev);
  run.begin = 0;
  run.on = false;
  if (run.set++ >= d.sets) {
    if (!state.learned[x.id]) run.fresh++;
    state.learned[x.id] = (state.learned[x.id] ?? 0) + 1;
    state.last = { ...state.last, [x.id]: run.sets };
    state.lit[areaOf(x.group)] = today();
    state.trainedDays = [...new Set([...(state.trainedDays ?? []), today()])];
    state.plates++;
    state.voiceOn = run.voice;
    markToday();
    save();
    run.set = 1;
    run.sets = [];
    run.at++;
    navigator.vibrate?.(40);
  }
  save();
  if (run.at >= routine.ids.length) return go("done");
  run.restEnd = Date.now() + REST[me().goal] * 1000;
  run.warned = false;
  tell(!secs && reps >= goal && line("praise"), line("rest"));
  render();
}

// The app counts the figure's reps, so people can correct what they really did in the last set
// How many reps people really did decides their pace and whether they beat the ghost
function learnFrom({ x, sets, i, secs, ghost, took, before, beat, key }) {
  beat[ghost && sets[i] > ghost ? "add" : "delete"](key);
  if (!secs) state.pace = { ...state.pace, [x.id]: paceOf(before, took, sets[i]) };
}
const did = () => t(prev.secs ? "{n} sec" : "{n} reps", { n: prev.sets[prev.i] });
const didRow = (label) => `<div class="did"><span>${label}</span><button data-do="less" aria-label="${t("One less")}">−</button><b id="did" aria-live="polite">${did()}</b><button data-do="plus" aria-label="${t("One more")}">+</button></div>`;
const beaten = () => prev.beat.size ? t("Ghost beaten: {n} sets.", { n: prev.beat.size }) : "";
function fixCount(by) {
  const { sets, i, secs } = prev;
  sets[i] = Math.min(Math.max(sets[i] + by * (secs ? 5 : 1), 0), secs ? 600 : 100);
  learnFrom(prev);
  $("#did").textContent = did();
  if ($("#beaten")) $("#beaten").textContent = beaten();
  save();
}

function endRest() {
  run.restEnd = 0;
  navigator.vibrate?.(60);
  render();
}

function startSet() {
  run.on = true;
  stage.clock = 0;
  $("#count").textContent = 0;
  $("#of").textContent = `/ ${t(run.aim.secs ? "{n} sec" : "{n} reps", { n: run.aim.goal })}`;
  $("[data-do=next]").textContent = t("Set done");
  navigator.vibrate?.(60);
  tell(line("go"));
}

// One more rep, or one more second of a timed exercise. After the goal the figure keeps moving, because people may still be going.
function count() {
  const { goal, ghost, secs } = run.aim, won = ghost > 0 && run.count === ghost;
  if (run.count >= goal) return;
  run.count++;
  const moment = coachMoment(run.count, run.aim), left = goal - run.count;
  $("#count").textContent = run.count;
  if (won) {
    stage.setGhost(false);
    navigator.vibrate?.([40, 60, 40]);
  }
  if (run.count === goal) {
    $("[data-do=next]").classList.add("ready");
    navigator.vibrate?.(60);
  }
  const says = [won && t("You beat your ghost!"), moment && (!won || !left) && line(moment.say)].filter(Boolean);
  if (says.length) {
    tell(...says);
    $(".cue").innerHTML = `<strong>${says.join(" ")}</strong>`;
    $(".cue").classList.toggle("strict", !won && !!moment.strict);
  } else {
    // Counting must not cut off the coach's opening line
    if (secs ? left <= 3 : !talking()) tell(String(secs ? left : run.count));
    // A second is too short to read a line, so timed exercises keep it up
    if (!secs) $(".cue").innerHTML = run.cue;
  }
}
const counting = () => run?.on && screen === "train" && !$("#ask").open;
stage.onRep = () => { if (counting() && !run.aim.secs) count(); };

// The backend's plan for a routine, or null to let the app pick. Asked once a day per routine.
const plans = new Map();
let noPlans = false;
async function coachPlan(key, { name, areas }) {
  const p = me(), id = [key, today(), p.level, p.days, p.goal, p.place, p.own].join();
  if (plans.has(id)) return plans.get(id);
  if (noPlans) return null;
  $("#stage").hidden = true;
  $("#top").innerHTML = heading(t(name), "start");
  $("#panel").innerHTML = `<p class="note" role="status">${t("Your coach is picking exercises…")}</p>`;
  try {
    const plan = fromPlans(await Promise.all(areas.map(async (muscle) => {
      const r = await fetch("api/plan", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ level: p.level, days: p.days, goal: p.goal, muscle, equipment: p.kit, done: Object.keys(state.learned) }) });
      if (!r.ok) throw new Error(`plan ${r.status}`);
      return r.json();
    })), p);
    if (plan) plans.set(id, plan);
    return plan;
  } catch {
    noPlans = true;
    return null;
  }
}

// Keeps the phone's screen on during a workout
let awake = null;
async function stayAwake(on) {
  if (on === !!awake) return;
  if (!on) { awake.release(); awake = null; return; }
  try {
    awake = await navigator.wakeLock?.request("screen");
    awake?.addEventListener("release", () => (awake = null));
  } catch { /* the phone may refuse, for example on low battery */ }
}

// Draws the photo over the stage, asks the backend what it shows, then opens that machine
async function scan(file) {
  const box = $("#photo"), note = (line) => { const p = $("#panel [role=status]"); if (p) p.textContent = line; };
  let img;
  try { img = await createImageBitmap(file); } catch { return note(t("That file isn't a photo we can open.")); }
  const draw = (canvas, w, h, fit) => {
    const s = fit(w / img.width, h / img.height);
    Object.assign(canvas, { width: Math.round(fit === Math.max ? w : img.width * s), height: Math.round(fit === Math.max ? h : img.height * s) });
    canvas.getContext("2d").drawImage(img, (canvas.width - img.width * s) / 2, (canvas.height - img.height * s) / 2, img.width * s, img.height * s);
    return canvas;
  };
  box.className = "full busy";
  box.hidden = false;
  draw(box.querySelector("canvas"), $("#stage").clientWidth, $("#stage").clientHeight, Math.max);
  note(t("Looking at your machine…"));
  const mine = (photo = {});
  // Redrawing the photo smaller also removes its location data
  const image = draw(document.createElement("canvas"), 1024, 1024, (a, b) => Math.min(a, b, 1)).toDataURL("image/jpeg", 0.88);
  let id, failed;
  try {
    const r = await fetch("api/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image }) });
    if (!r.ok) throw new Error(`scan ${r.status}`);
    id = (await r.json()).id;
  } catch { failed = true; }
  if (photo !== mine) return;
  const m = machines.find((x) => x.id === id);
  if (m?.exercises.length) return go(`scan/${id}`);
  box.classList.remove("busy");
  note(failed ? t("The scanner can't answer right now. Try again, or pick it by name.") : m ? t("{name}: we can't show this one yet.", { name: t(m.name) }) : t("We couldn't find a machine we know. Move closer and try again."));
}

function ask(x) {
  const box = $("#ask"), quick = ["Make it harder", "Make it easier", "Where should I feel it?"];
  box.innerHTML = html`<form method="dialog"><h2 id="ask-title">${t("Ask about {name}", { name: t(x.name) })}</h2>
    <div class="chips">${quick.map((q) => `<button type="button" data-q="${t(q)}">${t(q)}</button>`).join("")}</div>
    <label><span class="sr">${t("Your question")}</span><input name="q" maxlength="200" placeholder="${t("Your question")}" autocomplete="off"></label>
    <p class="answer" aria-live="polite"></p>
    <div class="pair"><button value="close">${t("Close")}</button><button type="button" class="main" data-q="">${t("Ask")}</button></div></form>`;
  const send = async (question) => {
    if (!question) return;
    const out = box.querySelector(".answer");
    out.textContent = t("Thinking…");
    try {
      const r = await fetch("api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exercise: x.name, question, level: me().level, language: `${state.language}-IN` }) });
      if (!r.ok) throw new Error(`ask ${r.status}`);
      out.textContent = (await r.json()).answer;
      if (run?.voice) speak(out.textContent, `${state.language}-IN`);
    } catch {
      out.textContent = t("The coach can't answer right now. Try again in a moment.");
    }
  };
  box.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => send(b.dataset.q || box.querySelector("input").value.trim())));
  box.querySelector("form").onsubmit = (e) => { if (e.submitter?.value !== "close") { e.preventDefault(); send(box.querySelector("input").value.trim()); } };
  hush();
  // Asking something shouldn't make the set look slow
  const opened = Date.now();
  box.onclose = () => { if (run?.begin) run.begin += Date.now() - opened; };
  box.showModal();
}

let screen, actions, latest = 0;
async function render() {
  const mine = ++latest;
  let [name, arg] = location.hash.replace(/^#\/?/, "").split("/");
  if (!state.profile) name = "welcome";
  if (!SCREENS[name]) name = "home";
  if (name !== "train") hush();
  stayAwake(name === "train");
  $("#ask").open && $("#ask").close();
  screen = name;
  $("#tag").textContent = "";
  document.body.classList.remove("exploring");
  $("#stage").classList.remove("building");
  const s = await SCREENS[name](arg);
  if (!s || mine !== latest) return;
  actions = s;
  document.body.dataset.screen = name;
  $("#stage").hidden = s.figure === false;
  if (!s.keepPhoto) $("#photo").hidden = true;
  $("#strain").hidden = !["learn", "train"].includes(name) && !(name === "scan" && stage.exercise);
  $("#top").innerHTML = s.top;
  $("#panel").innerHTML = s.panel;
  $("#panel").scrollTop = 0;
  $("#turn").innerHTML = `${icon("turn")}<span class="sr">${t("Turn around")}</span>`;
  $("#strain .ends").innerHTML = `<span>${t("Stretch")}</span><span>${t("Squeeze")}</span>`;
  s.after?.();
}
$("#panel").onclick = (e) => { const b = e.target.closest("[data-do]"); if (b) actions.do[b.dataset.do](); };
$("#panel").onsubmit = (e) => { e.preventDefault(); actions.do[e.target.dataset.submit](new FormData(e.target)); };
$("#panel").onchange = (e) => actions.change?.(e);

// Finger on the body lights up muscles, finger beside it turns the body
const canvas = $("#view");
let drag = null, hovered = null;
function hover(e) {
  const area = areaOf(stage.pick(e.clientX, e.clientY));
  if (area === hovered) return;
  hovered = area;
  explore(area);
  if (area && drag) navigator.vibrate?.(8);
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  const on = screen === "home" && stage.pick(e.clientX, e.clientY);
  drag = { x: e.clientX, yaw: stage.goal.yaw, spin: !on };
  if (on) { hovered = null; hover(e); }
};
canvas.onpointermove = (e) => {
  if (drag?.spin) stage.goal.yaw = drag.yaw - (e.clientX - drag.x) * 0.6;
  else if (screen === "home" && (drag || e.pointerType === "mouse")) hover(e);
};
const letGo = () => { drag = hovered = null; if (screen === "home") explore(null); };
canvas.onpointerup = () => { const picked = drag && !drag.spin && hovered; letGo(); if (picked) go(`muscle/${picked}`); };
canvas.onpointercancel = letGo;
canvas.onpointerleave = () => { if (!drag) letGo(); };
$("#turn").onclick = () => { stage.goal.yaw += 180; };

let last = performance.now();
function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  stage.frame(dt);
  if (stage.exercise && !$("#strain").hidden) {
    const [group, tight] = stage.main();
    $("#strain b").textContent = t(AREA_NAMES[areaOf(group)]);
    $("#strain i").style.left = `${tight * 100}%`;
  }
  if (run && screen === "train" && !$("#ask").open) {
    if (run.restEnd) {
      const left = Math.ceil((run.restEnd - Date.now()) / 1000);
      if (left <= 0) endRest();
      else {
        $("#count").textContent = left;
        if (left <= 10 && !run.warned) { run.warned = true; tell(line("ready")); }
      }
    } else if (run.on) {
      if (run.aim.secs && (run.time += dt) >= run.count + 1) count();
    } else if (run.begin && $("#of")) {
      const left = Math.ceil((run.begin - Date.now()) / 1000);
      if (left > 0) $("#count").textContent = left;
      else startSet();
    }
  }
  requestAnimationFrame(tick);
}

await setLanguage(state.language);
window.onhashchange = render;
// The phone drops the "keep the screen on" request whenever the app is hidden
document.onvisibilitychange = () => { if (!document.hidden) stayAwake(screen === "train"); };
render();
// Screens without the figure don't need a second look, and drawing a form again would undo what people typed
if (await loadBody(me().body) && !$("#stage").hidden) render();
requestAnimationFrame(tick);
