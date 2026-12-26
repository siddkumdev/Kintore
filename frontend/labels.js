// Names muscles with thin lines, like a plate in an old anatomy book. Latin names are the same in every language.
export const LATIN = {
  chest: "Pectoralis major", shoulders: "Deltoideus", biceps: "Biceps brachii", triceps: "Triceps brachii", forearms: "Musculi antebrachii", core: "Musculi abdominis",
  back: "Musculi dorsi", glutes: "Musculi glutei", quads: "Quadriceps femoris", hamstrings: "Musculi ischiocrurales", calves: "Triceps surae",
};
const PARTS = {
  pec_upper: "Pars clavicularis", pec_mid: "Pars sternocostalis", pec_lower: "Pars abdominalis", delt_front: "Pars clavicularis", delt_side: "Pars acromialis", delt_rear: "Pars spinalis",
  biceps_long: "Caput longum", biceps_short: "Caput breve", brachialis: "Brachialis", triceps_long: "Caput longum", triceps_lateral: "Caput laterale", triceps_medial: "Caput mediale",
  brachioradialis: "Brachioradialis", wrist_flexors: "Flexor carpi radialis", flexor_ulnaris: "Flexor carpi ulnaris", wrist_extensors: "Extensor digitorum", extensor_ulnaris: "Extensor carpi ulnaris",
  abs: "Rectus abdominis", serratus: "Serratus anterior", oblique: "Obliquus externus", trap: "Trapezius", infraspinatus: "Infraspinatus", teres: "Teres major", lat: "Latissimus dorsi",
  erector: "Erector spinae", glute_max: "Gluteus maximus", glute_med: "Gluteus medius", tfl: "Tensor fasciae latae", rectus_femoris: "Rectus femoris", vastus_lateralis: "Vastus lateralis",
  vastus_medialis: "Vastus medialis", sartorius: "Sartorius", adductor_long: "Adductor longus", gracilis: "Gracilis", biceps_femoris: "Biceps femoris", semitendinosus: "Semitendinosus",
  semimembranosus: "Semimembranosus", gastroc: "Gastrocnemius", soleus: "Soleus", tibialis: "Tibialis anterior", peroneus: "Fibularis longus",
};
export const latinOf = (part) => PARTS[part.name] ?? PARTS[part.name.split("_")[0]];

const CELL = 6, EDGE = 14;

export class Labels {
  constructor(stage, box) {
    this.stage = stage;
    this.box = box;
    this.show([]);
  }

  // Each label: { text, has(part) }. `side` keeps them on the left or right edge, and they stay off the element `avoid`.
  show(wants, side = null, avoid = null) {
    Object.assign(this, { wants, side, avoid, items: null, still: 0 });
    this.box.replaceChildren();
  }

  frame(dt) {
    const { view, goal, info } = this.stage;
    if (!this.wants.length || !info) return;
    // Turning the body changes what can be seen, so the labels wait until it stands still again
    this.still = Math.abs(view.yaw - goal.yaw) < 0.6 && Math.abs(view.dist - goal.dist) < 0.02 ? this.still + dt : 0;
    if (this.items && Math.abs(goal.yaw - this.yaw) > 4) {
      this.items = null;
      this.box.replaceChildren();
    }
    if (!this.items && this.still > 0.15) this.place();
    for (const { line, dot, vertex, all } of this.items ?? []) {
      const { x, y, front } = this.stage.spot(vertex);
      line.setAttribute("x2", x); line.setAttribute("y2", y);
      dot.setAttribute("cx", x); dot.setAttribute("cy", y);
      all.style.opacity = front > 0 ? 1 : 0;
    }
  }

  place() {
    // On the home screen the picture starts left of the screen's edge
    const { stage, box } = this, near = EDGE - box.offsetLeft, far = box.clientWidth - EDGE, H = box.clientHeight, map = stage.map(CELL), used = [];
    // The figure moves, so the words need a place that stays free for the whole rep
    const maps = [map];
    if (stage.exercise) {
      for (const t of [0, 0.22, 0.48]) { stage.pretend(t); maps.push(stage.map(CELL)); }
      stage.pretend(stage.clock);
    }
    if (this.avoid) {
      const a = this.avoid.getBoundingClientRect(), b = box.getBoundingClientRect();
      used.push({ left: a.left - b.left, top: a.top - b.top, w: a.width, h: a.height });
    }
    this.items = [];
    this.yaw = stage.goal.yaw;
    for (const { text, has } of this.wants) {
      // Of the two arms or legs, the one next to the words, or else the one that shows most
      const spots = ["l", "r", ""].map((s) => deepest(map, (part) => part.side === s && has(part))).filter(Boolean);
      const spot = spots.sort((a, b) => (this.side === "left" ? a.x - b.x : b.deep - a.deep))[0];
      if (!spot) continue;
      const x = (spot.x + 0.5) * CELL, y = (spot.y + 0.5) * CELL, vertex = stage.nearest(spot.part, x, y);
      if (vertex === null) continue;
      const all = document.createElement("div");
      all.innerHTML = `<svg><line/><circle r="2.2"/></svg><p>${text}</p>`;
      box.append(all);
      // Only as wide as its words, so the line starts right next to them
      const p = all.lastChild, words = document.createRange();
      const widths = [...p.childNodes].map((n) => { words.selectNodeContents(n.firstChild ?? n); return words.getBoundingClientRect().width; });
      p.style.width = `${Math.ceil(Math.max(...widths)) + 1}px`;
      const w = p.offsetWidth, h = p.offsetHeight;
      let best = null, least = Infinity;
      for (const side of this.side ? [this.side] : ["left", "right"]) for (let top = 4; top + h < H - 4 - stage.room; top += 6) {
        const left = side === "left" ? near : far - w;
        if (used.some((u) => u.left < left + w && left < u.left + u.w && u.top < top + h + 6 && top < u.top + u.h + 6)) continue;
        // Close to the muscle, and over as little of the drawing as possible
        let over = 0;
        for (let a = left; a < left + w; a += CELL) for (let b = top; b < top + h; b += CELL) for (const m of maps) if (m.at(Math.floor(a / CELL), Math.floor(b / CELL)) !== undefined) over++;
        const from = side === "left" ? left + w : left, cost = Math.hypot(from - x, (top + h / 2 - y) * 1.3) + over * 9;
        if (cost < least) { least = cost; best = { left, top, w, h, side, from }; }
      }
      if (!best) { all.remove(); continue; }
      used.push(best);
      Object.assign(p.style, { left: `${best.left}px`, top: `${best.top}px`, textAlign: best.side });
      const [line, dot] = all.querySelectorAll("line, circle");
      line.setAttribute("x1", best.from + (best.side === "left" ? 4 : -4));
      line.setAttribute("y1", best.top + best.h / 2);
      this.items.push({ line, dot, vertex, all });
    }
  }
}

// The visible cell deepest inside a muscle: peels the muscle layer by layer until nothing is left
function deepest({ w, h, at }, has) {
  let left = [], last = null, deep = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const part = at(x, y); if (part && has(part)) left.push({ x, y, part }); }
  while (left.length) {
    last = { ...left[Math.floor(left.length / 2)], deep: deep++ };
    const on = new Set(left.map((c) => c.y * w + c.x));
    left = left.filter((c) => [1, -1, w, -w].every((d) => on.has(c.y * w + c.x + d)));
  }
  return last;
}
