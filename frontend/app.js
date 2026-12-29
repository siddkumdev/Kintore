import { LIST, BY_ID, KIT, AREAS, ROUTINES, WEEKS, REST, aim, paceOf, areasOf, addInk, drawn, inkFrom, fromPlans, DEFAULT_PROFILE, PLATES_PER_BAR, areaOf, canDo, forUser, forArea, routineFor, movesOn, moveOfTheDay, dose, progress, dayKey, streak, glow, dayPlan } from "./plan.js";
import { LANGUAGES, setLanguage, t } from "./lang.js";
import { speak, prepare, wake, hush, loudness, talking } from "./voice.js";
import { COACH, coachMoment } from "./coach.js";
import { BACK, FRONT, Stage } from "./stage.js";
import { BOTH, EASY, TROPHY, WEAK } from "./carry.js";
import { picture } from "./page.js";
import { ink } from "./ink.js";
import { Labels, LATIN, latinOf } from "./labels.js";
import { morph } from "./morph.js";
import { paint } from "./sea.js";

const $ = (q) => document.querySelector(q);
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const html = String.raw;

// shortcut: progress lives in this browser only, move it to the backend when users need accounts
const state = { profile: null, language: "en", plates: 0, days: [], learned: {}, lit: {}, routines: [] };
// Some browsers block storage. The app works there too, it only forgets everything when it's closed.
try { Object.assign(state, JSON.parse(localStorage.getItem("kintore"))); } catch { /* start fresh */ }
state.ink ??= inkFrom(state.learned);
const save = () => { try { localStorage.setItem("kintore", JSON.stringify(state)); } catch { /* blocked or full */ } };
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
const ICONS = { back: '<path d="M21 12H4M10 5l-7 7 7 7"/>', turn: '<path d="M4 9c4-5 13-5 16 0M20 9V4M20 9h-5M20 15c-4 5-13 5-16 0M4 15v5M4 15h5"/>' };
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

let stage;
try { stage = new Stage($("#view")); } catch (e) {
  await setLanguage(state.language);
  $("#panel").innerHTML = `<h2>Kintore</h2><p class="note">${t("This browser can't show 3D graphics. Turn on graphics acceleration in its settings, or open Kintore on your phone.")}</p>`;
  throw e;
}
const labels = new Labels(stage, $("#labels"));
if (location.hash === "#debug") window.stage = stage;

// Light or dark: what they picked in Settings, or else what their phone uses
const phone = matchMedia("(prefers-color-scheme: dark)"), still = matchMedia("(prefers-reduced-motion: reduce)");
const dark = () => (state.theme ? state.theme === "dark" : phone.matches);
function shade() {
  document.documentElement.toggleAttribute("data-dark", dark());
  $("[name=theme-color]").content = dark() || "night" in document.body.dataset ? "#0b0d0b" : "#f1f5ee";
}
phone.onchange = shade;
(still.onchange = () => (stage.still = still.matches))();

const go = (path) => { location.hash = `#/${path}`; };
// Away from a page that isn't there any more. It leaves the history too, or the phone's back button would only lead back here.
const leave = (path) => location.replace(`#/${path}`);
const link = (path, body, cls = "") => `<a href="#/${path}" class="${cls}">${body}</a>`;
// Every move has a number, like the figures in a book
const fig = (x) => `Fig. ${LIST.indexOf(x) + 1}`;
const row = (x, extra = "") => html`<b>${t(x.name)}</b><small>${isNew(x.id) ? `<em>${t("New")}</em>` : ""}${t(x.gear)}${extra}</small><i class="fig">${fig(x)}</i>`;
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

// How much of each muscle's drawing is inked in, for the figure
const inkLevels = (lines = state.ink) => {
  const parts = Object.keys(AREAS).map((a) => [a, drawn(lines[a])]);
  return Object.fromEntries([["body", parts.reduce((s, [, k]) => s + k, 0) / parts.length], ...parts.flatMap(([a, k]) => AREAS[a].map((g) => [g, k]))]);
};
const finished = (area, lines = state.ink) => drawn(lines[area]) === 1;
const percent = (area, lines = state.ink) => finished(area, lines) ? t("Finished") : t("{n}% drawn", { n: Math.floor(drawn(lines[area]) * 100) });
const quest = (area, lines) => `<b class="${finished(area, lines) ? "mark" : ""}">${t(AREA_NAMES[area])}</b>`;
const inkBar = (area, lines = state.ink, was = lines) => `<span class="bar" aria-hidden="true" style="--was:${drawn(was[area])};--now:${drawn(lines[area])}"><i></i></span>`;
// Chrome has no month names for Punjabi and writes "M12"
const dateParts = (date, parts) => Object.fromEntries(new Intl.DateTimeFormat(state.language === "pa" ? "en" : `${document.documentElement.lang}-u-nu-latn`, parts).formatToParts(date).map((d) => [d.type, d.value]));
const dayOf = (page) => dateParts(new Date(`${page.day}T12:00`), { day: "numeric", month: "short", year: "numeric" });
// The muscles an exercise works hardest, pointed out on the figure
const working = (x) => Object.entries(areasOf(x)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a]) => ({ text: `${t(AREA_NAMES[a])}<i>${LATIN[a]}</i>`, has: (part) => areaOf(part.group) === a && stage.work[stage.info.parts.indexOf(part)] > 0 }));
const heading = (title, back = "") => html`${link(back, `${icon("back")}<span class="sr">${t("Go back")}</span>`, "back")}<h1>${title}</h1>`;

// Each screen fills the header and panel. `figure: false` hides the 3D body.
let routine = { name: "", ids: [] }, run = null, machines, photo = null, draft = { name: "", ids: [] };
// A workout is saved after every set, because phones close pages in the background and a wrong swipe leaves the page
if (state.going?.day === today()) {
  routine = state.going.routine;
  run = { ...state.going.run, beat: new Set(state.going.run.beat) };
}
const keepRun = () => { state.going = { day: today(), routine, run: { ...run, beat: [...run.beat], restEnd: 0 } }; save(); };
const unfinished = () => run && (run.at || run.set > 1);
const goOn = () => (unfinished() ? link("train", t("Continue your workout"), "button main") : "");

// The setup questions. While onboarding, the figure acts out each answer and `note` says what it changes.
const WHOLE = { yaw: 14, tilt: 4, dist: 3.95, look: [0, 0.93, 0] };
const QUESTIONS = [
  {
    key: "body", ask: "Which body should we show?", options: [["male", "Male"], ["female", "Female"]],
    note: () => t("This only changes the figure you see."),
    show: (v) => { figure(null, WHOLE); swapBody(v); },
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

// The new move of the day, in big letters
const daily = (move, why) => link(`learn/${move.id}`, `<small>${t(why)}</small><b class="mark">${t(move.name)}</b><small>${fig(move)}. ${t(move.gear)}</small>`, "today");

const SCREENS = {
  // welcome: hello and language. welcome/1 to welcome/5: one question each
  welcome(arg) {
    if (state.profile) return leave("");
    const open = QUESTIONS.findIndex((q) => !(q.key in setup)), step = Math.min(+arg || 0, open < 0 ? QUESTIONS.length : open + 1);
    if (!step) {
      figure(null, WHOLE);
      carry("Kintore", TROPHY);
      lightUp(TOUR, 350);
      const pick = (code) => async () => {
        state.language = code;
        save();
        await setLanguage(code);
        await render();
        $(".moves [aria-pressed=true]")?.focus();
      };
      return {
        top: html`<h1 class="sr">Kintore</h1>`,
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
      big: `<p aria-hidden="true">${step}</p>`, top: html`${link(`welcome/${step - 1}`, `${icon("back")}<span class="sr">${t("Go back")}</span>`, "back")}<span class="steps" role="img" aria-label="${t("Question {n} of {of}", { n: step, of: QUESTIONS.length })}">${QUESTIONS.map((_, i) => `<i class="${i < step ? "on" : ""}"></i>`).join("")}</span>`,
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
    lightUp(TOUR, 200);
    return {
      top: html`<h1>${t("Your coach is ready")}</h1>`,
      panel: html`${move ? daily(move, "Learn your first move and start a streak") : ""}${link("", t("Show my body map"), "plain")}`,
    };
  },

  home() {
    const p = me(), plan = dayPlan(p, state), { next, last } = plan, on = unfinished(), mood = on ? "going" : plan.mood, start = on ? "train" : `mode/${next}`, { name } = ROUTINES[next];
    const areas = on ? [...new Set(routine.ids.map((id) => areaOf(BY_ID[id].group)))] : ROUTINES[next].areas;
    const move = state.learnedOn !== today() && moveOfTheDay(p, state.learned, today()), n = streak(state.days), ids = routineFor(p, areas, state.learned);
    // On a rest day, or when the streak is about to end, one new move matters more than a workout
    const learnFirst = ["rest", "risk"].includes(mood), lit = learnFirst && move ? [areaOf(move.group)] : areas, [yaw] = LOOK[lit[0]];
    const [lead, say, more = t("{n} exercises, {m} new to you", { n: ids.length, m: ids.filter(isNew).length })] = {
      going: [t("Continue your workout"), routine.name, `${on && run.at + 1}/${routine.ids.length}`],
      first: [t("First up:"), t(name)], next: [t("Next up:"), t(name)], back: [`${t("Welcome back.")} ${t("Next up:")}`, t(name)],
      done: [`${t("{workout} done.", { workout: t(ROUTINES[last ?? next].name) })} ${t("Next up:")}`, t(name)],
      rest: ["", t("Week done."), t("Enjoy your rest.")], risk: ["", t("One move saves your streak."), move ? t(move.name) : ""],
    }[mood];
    figure(null, { yaw: yaw + 16, tilt: -4 });
    // The longer the streak, the easier he carries today's word
    carry(say, n >= 7 ? EASY : n ? BOTH : WEAK);
    stage.draw(inkLevels());
    target = lit.flatMap((a) => AREAS[a]);
    stage.light(litMuscles(), target);
    document.body.style.setProperty("--mark", mood === "risk" ? "var(--hot)" : "var(--neon)");
    const when = dateParts(new Date(), { weekday: "short", day: "numeric", month: "short" });
    const menu = [[start, "Start"], ["learn", "Learn"], ["scan", "Scan"], ["create", "Create"], ["profile", "Profile"], ["settings", "Settings"]];
    return {
      top: html`<h1 class="sr">${esc(say)}</h1><p class="date"><b>${when.day}</b><span>${when.month}<br>${when.weekday}</span></p><p class="streak">${n ? `<span>${t(n === 1 ? "day streak" : "days in a row")}</span><b class="${mood === "risk" ? "mark" : ""}">${n}</b>` : t("Start a streak today")}</p>`,
      panel: html`<nav class="sr" aria-label="${t("Muscles")}">${Object.keys(AREAS).map((a) => link(`muscle/${a}`, t(AREA_NAMES[a]))).join("")}</nav>
        <nav class="menu">${menu.map(([path, word], i) => `<a href="#/${path}" style="--i:${i}" class="${i === (learnFirst ? 1 : 0) ? "main" : ""}">${i === 1 && move && !learnFirst ? `<em>${t("New")}</em>` : ""}<span>${t(word)}</span></a>`).join("")}</nav>
        ${link(learnFirst ? (move ? `learn/${move.id}` : "learn") : start, `${lead ? `<small>${lead}</small>` : ""}<span class="sr">${esc(say)}</span><small>${more}</small>`, "today")}`,
    };
  },

  muscle(area) {
    if (!AREAS[area]) return leave("learn");
    const [yaw, y] = LOOK[area];
    figure(null, { yaw, tilt: 4, dist: 2.5, look: [0, y, 0] }, area);
    stage.light(litMuscles(area));
    stage.draw(inkLevels());
    const list = forArea(me(), area, state.learned), names = [...new Set(stage.info?.parts.filter((p) => areaOf(p.group) === area).map(latinOf))];
    return {
      top: heading(t(AREA_NAMES[area]), "learn"),
      panel: html`<div class="drawn">${inkBar(area)}<small>${percent(area)}</small></div><ul class="list">${list.map((x) => `<li>${link(`learn/${x.id}`, row(x))}</li>`).join("")}</ul>`,
      labels: names.filter(Boolean).slice(0, 4).map((name) => ({ text: `<i>${name}</i>`, has: (part) => areaOf(part.group) === area && latinOf(part) === name })),
    };
  },

  // learn: every muscle, and how far its drawing is. learn/<id>: one move
  learn(id) {
    const x = BY_ID[id];
    if (!x) {
      const move = state.learnedOn !== today() && moveOfTheDay(me(), state.learned, today()), known = Object.keys(state.learned).length;
      return {
        figure: false, top: heading(t("Learn")),
        panel: html`${move ? daily(move, "Today's new move") : `<p class="note">${t(state.learnedOn === today() ? "Learned. Come back tomorrow for the next one." : "You know every move at your level.")}</p>`}
          <ul class="list quests">${Object.keys(AREAS).map((a) => `<li>${link(`muscle/${a}`, `${quest(a)}<i class="fig">${percent(a)}</i>${inkBar(a)}`)}</li>`).join("")}</ul>
          <p class="note">${t("Every rep draws a line. Train a muscle until its drawing is finished.")} ${t("{n} of {of} moves learned", { n: known, of: LIST.length })}</p>`,
      };
    }
    figure(x);
    return {
      top: heading(t(x.name), `muscle/${areaOf(x.group)}`), big: `<p aria-hidden="true">${t(AREA_NAMES[areaOf(x.group)])}</p>`,
      panel: html`<p class="note">${fig(x)}. ${t(x.gear)}</p><ol class="cues">${x.cues.map((c) => `<li>${t(c)}</li>`).join("")}</ol>
        <div class="pair"><button data-do="ask">${t("Ask the coach")}</button><button data-do="learned" class="main">${t(isNew(id) ? "Got it" : "Done")}</button></div>`,
      labels: working(x),
      do: { ask: () => ask(x), learned: () => learn(id) },
    };
  },

  // scan: take a photo. scan/list: pick by name. scan/<id>: the machine, built out of the photo if there is one
  async scan(id) {
    machines ??= await fetch("equipment.json").then((r) => r.json());
    const file = (word, main) => html`<label class="button file ${main ? "main" : ""}">${t(word)}<input type="file" accept="image/*" ${main ? 'capture="environment"' : ""} data-photo></label>`;
    if (id === "list") return {
      figure: false, top: heading(t("Pick your machine"), "scan"),
      panel: html`<ul class="list">${machines.filter((m) => m.exercises.length).map((m) => `<li>${link(`scan/${m.id}`, `<b>${t(m.name)}</b>`)}</li>`).join("")}</ul>`,
    };
    const m = machines.find((x) => x.id === id && x.exercises.length);
    if (!m) {
      photo = null;
      figure(null, { yaw: 14, tilt: 4, dist: 4.5, look: [0, 0.93, 0] });
      return {
        top: heading(t("Scan a machine")), big: `<p aria-hidden="true">${t("Scan")}</p>`,
        panel: html`<p class="note" role="status">${t("Take a photo of one machine and see how to use it.")}</p>${file("Take a photo", true)}<div class="pair">${file("Choose a photo")}${link("scan/list", t("Pick it by name"), "button")}</div>`,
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
    if (stage.info && !still.matches) {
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
      top: heading(t(m.name), "scan"), panel: body(), keepPhoto: !!from, labels: working(x),
      do: { ...Object.fromEntries(moves.map((y) => [y.id, () => { x = y; figure(x); labels.show(working(x)); $("#stage").classList.remove("building"); $("#panel").innerHTML = body(); }])), learned: () => learn(x.id) },
    };
  },

  start() {
    const p = me();
    const card = (path, name, ids) => `<li>${link(path, `<b>${name}</b><small>${t("{n} exercises, {m} new to you", { n: ids.length, m: ids.filter(isNew).length })}</small>`)}</li>`;
    return {
      figure: false, top: heading(t("Pick a workout")),
      panel: html`<div class="moves" role="group" aria-label="${t("What can you train with?")}">${Object.entries(PLACES).map(([k, name]) => `<button data-do="${k}" aria-pressed="${p.place === k}">${t(name)}</button>`).join("")}</div>
        ${p.place === "home" ? link("profile/kit", p.own.length ? t("Your equipment: {list}", { list: p.own.map((k) => t(KIT[k])).join(", ") }) : t("Pick your equipment"), "plain") : ""}
        ${goOn()}<ul class="list">${state.routines.map((r, i) => card(`mode/my-${i}`, esc(r.name), r.ids)).join("")}
        ${Object.entries(ROUTINES).map(([k, r]) => card(`mode/${k}`, t(r.name), routineFor(p, r.areas, state.learned))).join("")}</ul>
        ${link("create", t("Create workout"), "button")}`,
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
    if (!mine && !preset) return leave("start");
    const r = mine ? { ...mine } : { name: t(preset.name), ...((await coachPlan(key, preset)) ?? { ids: routineFor(me(), preset.areas, state.learned) }) };
    const { kit } = me(), short = mine && kit && r.ids.some((id) => !canDo(BY_ID[id], kit));
    let sure = false;
    const begin = (voice) => () => {
      if (voice) wake();
      routine = r;
      run = { voice, at: 0, set: 1, count: 0, sets: [], fresh: 0, beat: new Set(), restEnd: 0, begin: 0, on: false, ink: { ...state.ink } };
      go("train");
    };
    return {
      figure: false, top: heading(esc(r.name), mine ? "start" : ""),
      panel: html`${r.doses ? `<p class="note">${t("Picked for you by your AI coach")}</p>` : ""}${short ? `<p class="note">${t("Some of these need equipment you don't have right now.")}</p>` : ""}<ul class="list">${r.ids.map((id) => `<li>${row(BY_ID[id], ` · ${amount(BY_ID[id], r)}`)}</li>`).join("")}</ul>
        ${goOn()}<button class="${unfinished() ? "" : "main"}" data-do="voice">${t("With voice coach")}</button><button data-do="visual">${t("Visual only")}</button>
        ${mine ? `${link(`create/${key.slice(3)}`, t("Edit workout"), "plain")}<button class="plain" data-do="remove">${t("Delete this workout")}</button>` : link("start", t("Pick a workout"), "plain")}`,
      do: { voice: begin(true), visual: begin(false), remove: () => {
        if (!sure) return (sure = true), ($("[data-do=remove]").textContent = t("Tap again to delete it"));
        state.routines.splice(+key.slice(3), 1); save(); go("start");
      } },
    };
  },

  train() {
    if (!run) return leave("start");
    const x = BY_ID[routine.ids[run.at]], d = doseOf(x), last = state.last?.[x.id]?.[run.set - 1], rest = run.restEnd > 0;
    const a = (run.aim = aim(x, d, last)), units = (n) => t(a.secs ? "{n} sec" : "{n} reps", { n });
    if (stage.exercise !== x) figure(x);
    stage.setGhost(!rest && a.ghost > 0);
    run.count = 0;
    stage.playing = true;
    stage.pace = a.secs ? null : paceFor(x);
    const top = html`${heading(t(rest ? "Rest" : x.name), "start")}<small>${run.at + 1}/${routine.ids.length}</small>`, set = `${t("Set")} ${run.set}/${d.sets}`;
    if (rest) return {
      top, back: `<span id="count"></span><small>${t("{n} sec", { n: "" })}</small>`,
      panel: html`<p class="cue"><small>${t("Next")}</small><br><b class="set">${t(x.name)}</b> ${set}</p>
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
      top, back: `<span id="count"></span><small id="of">${t("Get in position")}</small>`,
      panel: html`<b class="set">${set}</b><p class="cue" aria-live="polite">${run.cue}</p>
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
      top, back: `${digits(a.goal)}<small>${t(a.secs ? "{n} sec" : "{n} reps", { n: "" })}</small>`, labels: working(x),
      panel: html`<b class="set">${set}</b><p class="cue" aria-live="polite">${(run.cue = `${nudge ? `<strong>${nudge}</strong><br>` : ""}${cue}`)}</p>
        <div class="pair"><button data-do="ask">${t("Ask the coach")}</button><button class="main" data-do="go">${t("Start set")}</button></div>`,
      do: { ask: () => ask(x), go: () => {
        run.begin = Date.now() + 5000;
        if (run.voice) for (const said of [[line("go")], ...Array.from({ length: a.goal }, (_, i) => saying(i + 1).words)]) if (said.length) prepare(spoken(said), voiceLanguage());
        if (!talking()) tell(t("Get in position"));
        render();
      } },
    };
  },

  // The finished page: today's muscles on the body, and how much further their drawings got
  done() {
    if (!run) return leave("");
    const { fresh, ink: was } = run, page = { name: routine.name, day: today(), ids: routine.ids, fresh, was, ink: { ...state.ink } }, bye = COACH.finish[state.plates % COACH.finish.length];
    run = null;
    delete state.going;
    state.pages = [...(state.pages ?? []), page];
    save();
    const { top, quests, share } = plate(page, state.pages.length, was);
    // The new ink runs in once the page is out of the water
    setTimeout(() => { if (screen === "done") stage.draw(inkLevels(), 2.4); }, 1000);
    if (state.voiceOn) speak(t(bye), voiceLanguage());
    return {
      top,
      panel: html`${quests}<p class="note">${t(bye)} ${t("Exercises finished: {n}. New to you: {m}.", { n: page.ids.length, m: fresh })} <span id="beaten">${beaten()}</span></p>${didRow(t("Your last set"))}
        <div class="pair"><button data-do="share">${t("Share")}</button><a href="#/" class="button main">${t("See my body")}</a></div>`,
      do: { share, less: () => fixCount(-1), plus: () => fixCount(1) },
    };
  },

  // An older page of their book
  page(n) {
    const page = state.pages?.[n - 1];
    if (!page) return leave("profile");
    const { top, quests, share } = plate(page, n), when = dayOf(page);
    return {
      top: `${link("profile", `${icon("back")}<span class="sr">${t("Go back")}</span>`, "back")}${top}`,
      panel: html`${quests}<p class="note">${when.day} ${when.month} ${when.year}<br>${page.ids.map((id) => t(BY_ID[id].name)).join(", ")}</p><button class="main" data-do="share">${t("Share")}</button>`,
      do: { share },
    };
  },

  // create: a new workout, half-filled ones are kept. create/<number>: change a saved one
  create(arg) {
    const old = arg && state.routines[+arg];
    if (arg && !old) return leave("start");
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
    const p = me(), book = (state.pages ?? []).map((page, i) => ({ page, n: i + 1, when: dayOf(page) })).reverse();
    if (arg === "kit") requestAnimationFrame(() => $("#kit")?.scrollIntoView({ block: "center" }));
    return {
      figure: false, top: heading(t("Profile")),
      panel: html`<div class="level"><b>${t("Level {n}", { n: progress(state.plates).level })}</b><span class="bar" role="img" aria-label="${t("{n} of {of} plates to the next level", { n: progress(state.plates).loaded, of: PLATES_PER_BAR })}" style="--was:${progress(state.plates).loaded / PLATES_PER_BAR};--now:0"></span></div>
        ${book.length ? `<details><summary>${t("Your book")}</summary><ul class="list">${book.map(({ page, n, when }) => `<li>${link(`page/${n}`, `<b>${esc(page.name)}</b><small>${when.day} ${when.month} ${when.year}</small><i class="fig">${t("Page {n}", { n })}</i>`)}</li>`).join("")}</ul></details>` : ""}<form data-submit="save">${QUESTIONS.map((q) => `<fieldset><legend>${t(q.ask)}</legend>${choices(q, p[q.key])}${q.key === "place" ? kitPicks(p) : ""}</fieldset>`).join("")}<button class="main">${t("Save")}</button></form>`,
      change: ({ target }) => {
        if (target.name === "place") $("#kit").hidden = target.value !== "home";
        if (target.name === "body") stage.get(target.value).catch(() => {});
      },
      do: {
        save: (f) => {
          state.profile = { ...Object.fromEntries(QUESTIONS.map((q) => [q.key, valueOf(q, f.get(q.key))])), own: f.getAll("own") };
          save();
          go(arg === "kit" ? "start" : "");
          if (stage.sex !== me().body) swapBody(me().body);
        },
      },
    };
  },

  settings() {
    return {
      figure: false, top: heading(t("Settings")),
      panel: html`<fieldset><legend>${t("Language")}</legend>${Object.entries(LANGUAGES).map(([k, n]) => `<label class="chip"><input type="radio" name="language" value="${k}" ${state.language === k ? "checked" : ""}><span lang="${k}">${n}</span></label>`).join("")}<p class="note">${t("The voice coach uses this language too.")}</p></fieldset>
        <fieldset><legend>${t("Light or dark")}</legend>${[["", "Same as phone"], ["light", "Light"], ["dark", "Dark"]].map(([k, n]) => `<label class="chip"><input type="radio" name="theme" value="${k}" ${(state.theme ?? "") === k ? "checked" : ""}><span>${t(n)}</span></label>`).join("")}</fieldset>`,
      change: async (e) => {
        state[e.target.name] = e.target.value;
        save();
        if (e.target.name === "theme") return shade();
        await setLanguage(state.language);
        render();
      },
    };
  },
};

// A page of their book: he holds up the workout's name, with that day's muscles drawn as far as they were then. `from` is where the drawing starts.
function plate(page, n, from = page.ink) {
  const { name, ids, fresh, was, ink } = page, trained = [...new Set(ids.map((id) => areaOf(BY_ID[id].group)))], gain = (a) => ink[a] - (was[a] ?? 0);
  figure(null, { yaw: LOOK[trained[0]][0] + 8, tilt: -4 });
  carry(name, TROPHY);
  stage.light(Object.fromEntries(trained.flatMap((a) => AREAS[a].map((g) => [g, 1]))));
  stage.draw(inkLevels(from), 0.1);
  const areas = Object.keys(AREAS).filter((a) => gain(a) >= 1).sort((a, b) => gain(b) - gain(a)).slice(0, 4);
  return {
    top: html`<h1 class="sr">${esc(name)}</h1><p class="folio">${t("Page {n}", { n: `<b>${n}</b>` })}</p>`,
    quests: html`<ul class="list quests">${areas.map((a) => `<li>${quest(a, ink)}${inkBar(a, ink, was)}<small>${percent(a, ink)}</small></li>`).join("")}</ul>`,
    share: async () => {
      const when = dayOf(page);
      const canvas = picture(stage, {
        dark: dark(), date: [when.day, when.month, when.year], page: [t("Page {n}", { n: "" }).trim(), String(n)],
        rows: areas.map((a) => ({ name: t(AREA_NAMES[a]), note: percent(a, page.ink), was: drawn(was[a]), now: drawn(page.ink[a]) })),
        head: t("Exercises finished: {n}. New to you: {m}.", { n: ids.length, m: fresh }), text: ids.map((id) => `${fig(BY_ID[id])} ${t(BY_ID[id].name)}`).join(", "),
      });
      const file = new File([await new Promise((done) => canvas.toBlob(done))], `kintore-${n}.png`, { type: "image/png" });
      // Closing the share sheet again is fine. Browsers without one save the picture.
      if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
      Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name }).click();
    },
  };
}

// One of the coach's lines for this moment. Changes with every set, so they don't repeat back to back.
const line = (moment) => t(COACH[moment][(run.at + run.set) % COACH[moment].length]);
// Says the parts as sentences, if the voice coach is on
function tell(...parts) {
  if (run.voice) speak(spoken(parts), voiceLanguage());
}
const spoken = (parts) => parts.filter(Boolean).map((p) => (/[.!?।]$/.test(p) ? p : `${p}.`)).join(" ");
const voiceLanguage = () => `${state.language}-IN`;

// He carries a word on this page. On pages where nobody calls this he lets go of it.
let carries = false;
function carry(text, how) {
  carries = true;
  stage.carry.take(text, how);
}
// A word that lands makes waves, but not through the small words on the first page
let splash = 0;
stage.carry.onLand = (hit) => { splash = Math.min(screen === "welcome" ? 0.3 : 1.6, hit * 0.4); };

function figure(x, view, area) {
  wave++;
  stage.stance = area === "back" ? BACK : FRONT;
  if (stage.info) stage.setExercise(x);
  else stage.exercise = x;
  stage.light({});
  stage.draw();
  stage.playing = !!x;
  if (view) Object.assign(stage.goal, view);
}

const loadBody = (sex) => stage.load(sex).then(() => true, () => { document.body.dataset.flat = ""; $("#tag").textContent = t("The 3D body couldn't load. Check your connection and reload."); });

// Muscles light up one step after another while the body turns to show them. Opening a screen or lighting up again stops it.
const TOUR = [["quads", "calves"], ["core"], ["chest"], ["shoulders"], ["biceps", "forearms"]];
let wave = 0, target = [];

// The biggest type that fits. Words differ a lot in length between languages.
function fitText(el, max, high, min = 18) {
  el.style.fontSize = `${max}px`;
  let size = Math.min(max, Math.ceil(max * el.clientWidth / el.scrollWidth));
  do el.style.fontSize = `${size}px`; while ((el.scrollWidth > el.clientWidth || el.offsetHeight > high) && (size -= 2) >= min);
  return size;
}
// Where the water stands, where the giant letters must end and where the figure has faded out, all in pixels from the top of the page, and how deep the waves reach
let shore = innerHeight, lettersEnd = 0, ends = [0, 1e4], reach = 13;
function giant(words) {
  const box = $("#back");
  box.innerHTML = words;
  const el = box.firstChild, high = lettersEnd - box.offsetTop;
  let size = fitText(el, 300, high);
  // The body hides the lower lines, so long ones get smaller letters instead of a fourth line
  while (el.offsetHeight > 3.5 * parseFloat(getComputedStyle(el).lineHeight) && size > 40) size = fitText(el, size - 6, high);
}
// Fits the big words, and stands the body between the header and the words at the bottom
function layout() {
  const title = $("#top h1:not(.sr)"), page = $("#sea"), box = $("#stage"), panel = $("#panel"), full = "full" in document.body.dataset, top = (full || box.hidden ? panel : box).offsetTop, side = $(screen === "home" ? ".menu" : ".quests");
  if (title) {
    // One line if it stays big enough to read across a gym, otherwise two
    fitText(title, 44, 60, 32);
    if (title.offsetHeight > 60) fitText(title, 36, 96);
  }
  $("#back").style.top = "bare" in document.body.dataset ? "" : `${top + 12}px`;
  $("#back").style.fontSize = screen === "train" ? `${Math.min(270, box.clientHeight * 0.75)}px` : "";
  shore = panel.offsetTop - ($("#strain").hidden ? 14 : 66);
  // Not so deep that they run through small text
  reach = $("#strain").hidden ? 13 : 22;
  lettersEnd = panel.offsetTop - box.clientHeight * 0.45;
  if (box.hidden) shore = top + 18;
  // At home he stands to the left of the menu
  else stage.to = full ? { x: page.clientWidth * -0.22, y: 0, w: page.clientWidth * 1.22, h: page.clientHeight } : { x: 0, y: box.offsetTop, w: box.clientWidth, h: box.clientHeight };
  ends = full ? [-1e3, page.clientHeight + 200] : box.hidden ? [-1e3, -60] : [box.offsetTop - 16, panel.offsetTop + 6];
  if (full) {
    if (screen === "home") for (const a of side.children) {
      // Indian letters reach further up and down
      let size = (a.className ? 68 : 40) * (state.language === "en" ? 1 : 0.85);
      do a.style.fontSize = `${size}px`; while (a.lastChild.offsetWidth > box.clientWidth * 0.62 - 44 && (size -= 2) > 17);
    }
    else for (const b of side.querySelectorAll("b")) {
      b.style.fontSize = "";
      fitText(b, parseFloat(getComputedStyle(b).fontSize), 40, 16);
    }
    const from = panel.offsetTop + side.offsetTop, foot = panel.offsetTop + $(screen === "home" ? ".today" : ".quests + .note").offsetTop;
    // Start floats on the water. If Learn is the main word, or at the end of a workout, everything is in it. Without a single rep there are no bars.
    shore = side.firstElementChild?.className ? from + side.firstElementChild.offsetHeight - 24 : from - 24;
    if (side.firstElementChild) reach = 72;
    stage.place(Math.max(top + 12, 26), foot - 10, 0, page.clientWidth / 1.36, stage.carry.top);
  }
  // The name of the app and as much of him as fits below it
  if (screen === "welcome" && carries) { const m = page.clientWidth / 1.36, y = 24; stage.place(y, y + stage.carry.top * m, m, m, stage.carry.top); }
  if (actions?.big) giant(actions.big);
}
window.addEventListener("resize", layout);
// The water follows the panel when an answer or a tip makes it taller
new ResizeObserver(layout).observe($("#panel"));
// Letters change size when their font arrives, also after picking another language
document.fonts.ready.then(layout);
document.fonts.onloadingdone = layout;

// While a finger is on a muscle, its name takes the place of the giant letters and the menu fades
function explore(area) {
  stage.light(litMuscles(area), area ? [] : target);
  document.body.classList.toggle("exploring", !!area);
  $("#tag").innerHTML = area ? `<small>${percent(area)}</small>` : "";
  // The Latin name goes below the everyday one
  stage.carry.use(area, area ? [t(AREA_NAMES[area]), LATIN[area]] : undefined);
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

// The figure draws itself, line by line along its muscles
const sketch = () => { if (!still.matches) ink.born.value = 0; };
// The old body goes at once, so a tap always does something, even while the new one is still on its way. Then the new one draws itself.
async function swapBody(sex) {
  ink.born.value = -99;
  // The word falls again once the new one can catch it
  stage.carry.gone = true;
  stage.carry.word.visible = false;
  if (await loadBody(sex) && stage.sex === sex) ink.born.value = still.matches ? 1 : 0;
}

const paceFor = (x) => state.pace?.[x.id] ?? (x.secs ?? 3.6) * 1.25;
const paceText = (x) => t("{n} sec a rep", { n: Math.round(paceFor(x) * 10) / 10 });
function setPace(x, by) {
  state.pace = { ...state.pace, [x.id]: stage.pace = Math.min(Math.max(paceFor(x) * by, 1), 12) };
  $("#pace").textContent = paceText(x);
  save();
}

// Three giant digits only fit when they are smaller
const digits = (n) => (n > 99 ? `<i>${n}</i>` : n);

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
  addInk(state.ink, x, reps);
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
  if (run.at >= routine.ids.length) return go("done");
  keepRun();
  run.restEnd = Date.now() + REST[me().goal] * 1000;
  run.warned = false;
  tell(!secs && reps >= goal && line("praise"), line("rest"));
  render();
}

// How many reps people really did decides their pace and whether they beat the ghost
function learnFrom({ x, sets, i, secs, ghost, took, before, beat, key }) {
  beat[ghost && sets[i] > ghost ? "add" : "delete"](key);
  if (!secs) state.pace = { ...state.pace, [x.id]: paceOf(before, took, sets[i]) };
}
// The app counts the figure's reps, so people can correct what they really did in the last set
const did = () => t(prev.secs ? "{n} sec" : "{n} reps", { n: prev.sets[prev.i] });
const didRow = (label) => `<div class="did"><span>${label}</span><button data-do="less" aria-label="${t("One less")}">−</button><b id="did" aria-live="polite">${did()}</b><button data-do="plus" aria-label="${t("One more")}">+</button></div>`;
const beaten = () => prev.beat.size ? t("Ghost beaten: {n} sets.", { n: prev.beat.size }) : "";
function fixCount(by) {
  const { x, sets, i, secs } = prev, was = sets[i];
  sets[i] = Math.min(Math.max(was + by * (secs ? 5 : 1), 0), secs ? 600 : 100);
  addInk(state.ink, x, sets[i] - was);
  if (screen === "done") state.pages.at(-1).ink = { ...state.ink };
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
  $("#count").innerHTML = digits(0);
  $("#of").textContent = `/ ${t(run.aim.secs ? "{n} sec" : "{n} reps", { n: run.aim.goal })}`;
  $("[data-do=next]").textContent = t("Set done");
  navigator.vibrate?.(60);
  tell(line("go"));
}

// What the coach says at rep or second `n`: a line of his own, or else just the number. For timed exercises he only counts down the end.
function saying(n) {
  const { goal, ghost, secs } = run.aim, left = goal - n, won = ghost > 0 && n === ghost + 1, moment = coachMoment(n, run.aim);
  const lines = [won && t("You beat your ghost!"), moment && (!won || !left) && line(moment.say)].filter(Boolean);
  return { won, lines, strict: !won && !!moment?.strict, words: lines.length ? lines : !secs ? [String(n)] : left <= 3 ? [String(left)] : [] };
}

// One more rep, or one more second of a timed exercise. After the goal the figure keeps moving, because people may still be going.
function count() {
  const { goal, secs } = run.aim;
  if (run.count >= goal) return;
  run.count++;
  const { won, lines, strict, words } = saying(run.count);
  $("#count").innerHTML = digits(run.count);
  if (won) {
    stage.setGhost(false);
    navigator.vibrate?.([40, 60, 40]);
  }
  if (run.count === goal) {
    $("[data-do=next]").classList.add("ready");
    navigator.vibrate?.(60);
  }
  if (lines.length) {
    tell(...lines);
    $(".cue").innerHTML = `<strong>${lines.join(" ")}</strong>`;
    $(".cue").classList.toggle("strict", strict);
  } else {
    // Counting must not cut off the coach's opening line
    if (words.length && (secs || !talking())) tell(...words);
    // A second is too short to read a line, so timed exercises keep it up
    if (!secs) $(".cue").innerHTML = run.cue;
  }
}
const counting = () => run?.on && screen === "train" && !$("#ask").open;
stage.onRep = () => { if (counting() && !run.aim.secs) count(); };

// The backend's plan for a routine, or null to let the app pick. Asked once a day per routine.
const plans = new Map();
let plansFrom = 0;
async function coachPlan(key, { name, areas }) {
  const p = me(), id = [key, today(), p.level, p.days, p.goal, p.place, p.own].join();
  if (plans.has(id)) return plans.get(id);
  if (Date.now() < plansFrom) return null;
  document.body.dataset.screen = screen;
  delete document.body.dataset.full;
  $("#stage").hidden = document.body.toggleAttribute("data-bare", true);
  $("#top").innerHTML = heading(t(name), "start");
  $("#panel").innerHTML = `<p class="note" role="status">${t("Your coach is picking exercises…")}</p>`;
  layout();
  try {
    const plan = fromPlans(await Promise.all(areas.map(async (muscle) => {
      const r = await fetch("api/plan", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ level: p.level, days: p.days, goal: p.goal, muscle, equipment: p.kit, done: Object.keys(state.learned) }) });
      if (!r.ok) throw new Error(`plan ${r.status}`);
      return r.json();
    })), p);
    if (plan) plans.set(id, plan);
    return plan;
  } catch {
    plansFrom = Date.now() + 20000;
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
    const r = await fetch("api/scan", { method: "POST", signal: AbortSignal.timeout(30000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image }) });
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
  let latest = 0;
  const send = async (question) => {
    if (!question) return;
    const out = box.querySelector(".answer"), mine = ++latest;
    out.textContent = t("Thinking…");
    try {
      const r = await fetch("api/ask", { method: "POST", signal: AbortSignal.timeout(25000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exercise: x.name, question, level: me().level, equipment: me().kit, language: `${state.language}-IN` }) });
      if (!r.ok) throw new Error(`ask ${r.status}`);
      const { answer } = await r.json();
      // They closed this or asked something else in the meantime
      if (mine !== latest || !box.open) return;
      out.textContent = answer;
      if (run?.voice) speak(answer, voiceLanguage());
    } catch {
      if (mine === latest) out.textContent = t("The coach can't answer right now. Try again in a moment.");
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

// The water stands below the picture, and rises over the whole page for a set
let level = innerHeight, roll = 0, above = -1e3, below = 1e4, dry = 0, heardAt = 0;
// The voice as heights of the eight bumps: now, and what runs down through the waves, newest first
const loud = new Float32Array(8), said = [];
function swell(dt) {
  const sea = $("#sea"), W = sea.clientWidth, H = sea.clientHeight, { dataset } = document.body, night = "night" in dataset;
  // Slowly in a workout, and out of the way quickly everywhere else
  const k = still.matches ? 1 : Math.min(1, dt * (["train", "done"].includes(screen) ? 4 : 7));
  level += ((night ? -140 : shore) - level) * k;
  above += (ends[0] - above) * k;
  below += (ends[1] - below) * k;
  splash *= still.matches ? 0 : Math.exp(-dt * 1.5);
  if (!still.matches) roll += dt * (1 + splash);
  // Each word starts in the middle and spreads to both sides. The last reps come out taller.
  const strict = !!$(".cue.strict"), voice = loudness();
  loud.forEach((v, i) => { const up = (voice?.[i < 4 ? 3 - i : i - 4] ?? 0) * (strict ? 74 : 46); loud[i] += (up - v) * Math.min(1, dt * (up > v ? 30 : 9)); });
  if ((heardAt += dt) > 0.045) { heardAt = 0; said.unshift(loud.slice()); said.length = Math.min(said.length, 24); }
  said[0]?.set(loud);
  // During a set the voice shows behind his feet
  paint(sea, { top: level, reach, t: roll, dark: dark(), high: 1 + splash, said, strict, mid: night && level < 0 ? $("#panel").offsetTop - 64 : null });
  ink.roll.value = roll;
  ink.wide.value = W;
  ink.voice.value.set(loud);
  ink.night.value = dark() || level < -60;
  ink.sea.value.set((H - level) * 2, 2, 1 + splash, level);
  ink.ends.value.set((H - below) * 2, 100, (H - above) * 2, 32);
  // Nobody sees him once the water is over his head
  canvas.hidden = "bare" in dataset && below < -40;
  // White words wait until the black water is there and he is out of the way
  const wait = "full" in dataset ? 0 : Math.max(0, Math.round(Math.max(level + 14, screen === "train" ? 0 : Math.min(H, below - 6)) - $("#panel").offsetTop));
  if (wait !== dry) $("#panel").style.clipPath = (dry = wait) ? `inset(${wait}px 0 0)` : "";
}

let screen, actions, latest = 0, shown = "", drawnOn;
async function render() {
  const mine = ++latest;
  let [name, arg] = location.hash.replace(/^#\/?/, "").split("/");
  if (!state.profile) name = "welcome";
  if (!SCREENS[name]) name = "home";
  if (name !== "train") {
    hush();
    if (run) run.on = run.begin = 0;
  }
  stayAwake(name === "train");
  $("#ask").open && $("#ask").close();
  screen = name;
  $("#tag").textContent = "";
  document.body.classList.remove("exploring");
  $("#stage").classList.remove("building");
  carries = false;
  const s = await SCREENS[name](arg);
  if (!s || mine !== latest) return;
  actions = s;
  document.body.dataset.screen = name;
  document.body.classList.toggle("fresh", shown !== location.hash);
  shown = location.hash;
  drawnOn = today();
  if (name !== "home") document.body.style.removeProperty("--mark");
  document.body.toggleAttribute("data-night", name === "train" && run?.begin > 0);
  document.body.toggleAttribute("data-full", ["home", "done", "page"].includes(name));
  shade();
  // On pages without him he keeps the word and waits under water
  if (!carries && s.figure !== false) stage.carry.let(canvas.hidden);
  $("#stage").hidden = document.body.toggleAttribute("data-bare", s.figure === false);
  if (!s.keepPhoto) $("#photo").hidden = true;
  $("#strain").hidden = !["learn", "train"].includes(name) && !(name === "scan" && stage.exercise);
  $("#top").innerHTML = s.top ?? "";
  $("#panel").innerHTML = s.panel;
  $("#back").innerHTML = s.back ?? (s.figure === false ? `<span aria-hidden="true">${$("#top h1").innerHTML}</span>` : "");
  stage.room = $("#strain").hidden ? 0 : 44;
  labels.show(s.labels ?? [], name === "train" ? $("#back") : null);
  $("#panel").scrollTop = 0;
  $("#turn").innerHTML = `${icon("turn")}<span class="sr">${t("Turn around")}</span>`;
  $("#strain .ends").innerHTML = `<span>${t("Stretch")}</span><span>${t("Squeeze")}</span>`;
  layout();
}
$("#panel").onclick = async (e) => {
  const b = e.target.closest("[data-do]"), main = screen === "home" && e.target.closest("a.main, a.today");
  if (b) return actions.do[b.dataset.do]();
  if (!main) return;
  // He pushes the word off the page first
  e.preventDefault();
  await stage.carry.toss();
  location.hash = main.hash;
};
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
const letGo = () => { drag = null; if (hovered && screen === "home") explore(null); hovered = null; };
canvas.onpointerup = () => {
  const picked = drag && !drag.spin && hovered;
  if (!picked) return letGo();
  // The name of the muscle flies up, to where the next page has it
  drag = hovered = null;
  stage.carry.let();
  go(`muscle/${picked}`);
};
canvas.onpointercancel = letGo;
canvas.onpointerleave = () => { if (!drag) letGo(); };
$("#turn").onclick = () => { stage.goal.yaw += 180; };

let last = performance.now();
function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  swell(dt);
  stage.frame(dt);
  if (!$("#stage").hidden) labels.frame(dt);
  if (stage.exercise && !$("#strain").hidden) {
    $("#strain i").style.left = `${stage.tightness() * 100}%`;
  }
  if (run && screen === "train" && !$("#ask").open) {
    if (run.restEnd) {
      const left = Math.ceil((run.restEnd - Date.now()) / 1000);
      if (left <= 0) endRest();
      else {
        $("#count").innerHTML = digits(left);
        if (left <= 10 && !run.warned) { run.warned = true; tell(line("ready")); }
      }
    } else if (run.on) {
      if (run.aim.secs && Date.now() - run.begin >= (run.count + 1) * 1000) count();
    } else if (run.begin && $("#of")) {
      const left = Math.ceil((run.begin - Date.now()) / 1000);
      if (left > 0) $("#count").innerHTML = digits(left);
      else startSet();
    }
  }
  requestAnimationFrame(tick);
}

await setLanguage(state.language);
window.onhashchange = render;
document.onvisibilitychange = () => {
  if (document.hidden) return;
  // The phone drops the "keep the screen on" request whenever the app is hidden
  stayAwake(screen === "train");
  // Phones keep the app open for days
  if (drawnOn !== today() && ["home", "learn"].includes(screen)) render();
};
render();
// Screens without the figure don't need a second look, and drawing a form again would undo what people typed
if (await loadBody(me().body) && !$("#stage").hidden) { sketch(); render(); }
// The first question is which body to show, so the other one comes along too
if (!state.profile) stage.get("female").catch(() => {});
requestAnimationFrame(tick);
