import { EXERCISES, DEFAULT_PROFILE, PLATES_PER_BAR, planFor, progress, dayKey, daysThisWeek } from "./plan.js";
import { OUTLINE, VIEWS } from "./body.js";

const $ = (id) => document.getElementById(id);
const title = (word) => word[0].toUpperCase() + word.slice(1);

// shortcut: progress lives in this browser only, move it to the backend when users need accounts
const state = {
  profile: null,
  plates: 0,
  trained: {},
  days: [],
  ...JSON.parse(localStorage.getItem("gym-coach") ?? "{}"),
};
const save = () => localStorage.setItem("gym-coach", JSON.stringify(state));

let view = "front";
let muscle = "chest";
const plan = () => planFor(state.profile ?? DEFAULT_PROFILE, muscle);

const mirrored = (d) => `<path d="${d}"/><path d="${d}" transform="matrix(-1 0 0 1 200 0)"/>`;

function drawBody() {
  $("body").innerHTML =
    `<g class="outline"><ellipse cx="100" cy="27" rx="14" ry="18"/>${mirrored(OUTLINE)}</g>` +
    Object.entries(VIEWS[view])
      .map(([name, paths]) => `<g class="muscle" data-muscle="${name}" tabindex="0" role="button" aria-label="${title(name)}">${paths.map(mirrored).join("")}</g>`)
      .join("");
  $("flip").textContent = view === "front" ? "Show back" : "Show front";
}

function render() {
  const { level, loaded } = progress(state.plates);
  const target = (state.profile ?? DEFAULT_PROFILE).days;
  $("level").textContent = `Level ${level}`;
  $("week").textContent = `${daysThisWeek(state.days)} of ${target} days this week`;

  // Plates go on in pairs from the inside out, like a real bar
  const slot = (n) => `<i class="plate p${n >> 1}${n < loaded ? " on" : ""}"></i>`;
  const side = (first) => [0, 2, 4, 6].map((n) => slot(n + first)).join("");
  $("bar").innerHTML = `<span class="side left">${side(0)}</span><span class="grip"></span><span class="side">${side(1)}</span>`;
  $("bar").setAttribute("aria-label", `${loaded} of ${PLATES_PER_BAR} plates loaded towards level ${level + 1}`);

  for (const g of document.querySelectorAll(".muscle")) {
    g.setAttribute("aria-pressed", g.dataset.muscle === muscle);
    g.dataset.trained = Math.min(state.trained[g.dataset.muscle] ?? 0, 3);
  }
  $("muscle").value = muscle;
  $("exercises").innerHTML = plan()
    .map((e) => `<li><h2>${e.name}</h2><b>${e.sets} × ${e.target}</b><p>${e.cue}</p></li>`)
    .join("");
}

function pick(name) {
  muscle = name;
  if (!(name in VIEWS[view])) {
    view = view === "front" ? "back" : "front";
    drawBody();
  }
  render();
}

// Workout: one set at a time, one plate per finished exercise
let queue, index, set, done;

function renderSession() {
  const e = queue[index];
  $("session-step").textContent = e ? `Exercise ${index + 1} of ${queue.length}` : "Workout done";
  $("session-name").textContent = e ? e.name : `${title(muscle)} trained`;
  $("session-cue").textContent = e ? e.cue : `You loaded ${done} plates onto your bar.`;
  $("session-target").textContent = e ? `Set ${set} of ${e.sets}: ${e.target}` : "";
  $("session-next").textContent = e ? "Set done" : "Back to my body map";
  $("session-end").hidden = !e;
}

$("start").onclick = () => {
  [queue, index, set, done] = [plan(), 0, 1, 0];
  renderSession();
  $("session").showModal();
};

$("session-next").onclick = () => {
  if (!queue[index]) return $("session").close();
  if (set++ === queue[index].sets) {
    [index, set, done] = [index + 1, 1, done + 1];
    state.plates++;
    state.trained[muscle] = (state.trained[muscle] ?? 0) + 1;
    state.days = [...new Set([...state.days, dayKey(new Date())])];
    save();
    render();
  }
  renderSession();
};
$("session-end").onclick = () => $("session").close();

function openQuiz() {
  for (const [key, value] of Object.entries(state.profile ?? {}))
    $("quiz").querySelector(`[name=${key}][value="${value}"]`).checked = true;
  $("quiz").returnValue = "";
  $("quiz").showModal();
}
$("edit").onclick = openQuiz;
$("quiz").onclose = () => {
  if ($("quiz").returnValue !== "save") return;
  const answers = new FormData($("quiz").querySelector("form"));
  state.profile = { level: +answers.get("level"), days: +answers.get("days"), goal: answers.get("goal") };
  save();
  render();
};

$("muscle").innerHTML = Object.keys(EXERCISES).map((m) => `<option value="${m}">${title(m)}</option>`).join("");
$("muscle").onchange = (e) => pick(e.target.value);
$("flip").onclick = () => {
  view = view === "front" ? "back" : "front";
  drawBody();
  render();
};
$("body").onclick = (e) => {
  const g = e.target.closest(".muscle");
  if (g) pick(g.dataset.muscle);
};
$("body").onkeydown = (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  pick(e.target.dataset.muscle);
};

drawBody();
render();
if (!state.profile) openQuiz();
