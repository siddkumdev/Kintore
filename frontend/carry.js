// He carries today's word like a weight, and lifts it another way for every muscle.
import * as THREE from "three";
import { Rig, mix, pose } from "./rig.js";
import { Word } from "./word.js";

// Poses like the ones in exercises.js, plus the word. bar: where its bottom is, in the space of the chest.
// tip: how far it leans, in degrees. wide: how wide it is, 1 is normal.
const LEG = { a: [0.17, 0.085, -0.025], pole: [0.3, 0, 1], out: 16, down: 0, toes: 0 };
const arm = (x, y, z, pole, more) => ({ g: [x, y, z], pole, thumb: [-1, 0, 0], curl: 0.62, ...more });
const LOW = arm(0.37, 1.63, -0.03, [1, -0.75, -0.1]), HIGH = arm(0.35, 1.99, -0.03, [1, 0, 0.15]), ONE = arm(0.10, 1.985, -0.03, [1, 0, 0.2]);
const beside = (x) => arm(x, 1.735, 0, [1, -0.8, 0.15], { thumb: [0, 0, -1], curl: 0.15 });
const HOLD = { hip: [0, 0.955, 0], leg: LEG, arm: LOW, bar: [0, 1.615, -0.03], pitch: 0, side: 0, roll: 0, twist: 0, spine: 0, head: 4, tip: 0, wide: 1 };
const UP = { ...HOLD, arm: HIGH, bar: [0, 1.99, -0.03], head: -4 };
// Just above his head, so nothing of the word is hidden
const OVER = { ...HOLD, arm: arm(0.37, 1.83, -0.03, [1, -0.35, 0]), bar: [0, 1.815, -0.03] };
// His legs under a weight that lands on him, on top of whatever else he does
const GIVE = { hip: [0, 0.56, -0.19], pitch: 33, head: -12 };

// How he carries it
export const WEAK = 0, BOTH = 1, EASY = 2, TROPHY = 3;
export const WAYS = [
  { ...OVER, hip: [0.015, 0.83, -0.075], pitch: 15, head: 14, tip: -3, side: -2, arm: arm(0.37, 1.77, -0.06, [1, -0.45, 0]), bar: [0, 1.755, -0.03] },
  OVER,
  { ...HOLD, arm: { frame: "h", g: [0.185, 1.045, 0.035], pole: [1, 0.1, -0.5], fd: [-0.5, -0.45, 0.75], thumb: [0, 0.6, -0.8] }, bar: [-0.02, 1.985, -0.03], R: { arm: ONE } },
  UP,
];
// Every lift is a real exercise: the start, and the point where the muscle is squeezed
const FLEXED = { u: [0.95, 0.10, 0.12], f: [-0.15, 1, 0.1], e: 118, thumb: [-0.2, 0.2, -1], curl: 1, wrist: -20 }, OPEN = { u: [0.92, -0.2, 0.2], f: [0, 0.6, 0.8], e: 40, thumb: [-0.2, 0.4, -1], curl: 0.6 };
export const LIFTS = {
  // The chest brings the arms together, so he squeezes the word between his hands
  chest: [{ ...HOLD, arm: beside(0.43), beside: true }, { ...HOLD, arm: beside(0.25), beside: true, wide: 0.58, head: 8 }],
  shoulders: [HOLD, UP],
  // One hand holds the word up while the other shows off
  biceps: [{ ...WAYS[EASY], arm: OPEN, tip: 5 }, { ...WAYS[EASY], arm: FLEXED, tip: -3, side: -3 }],
  triceps: [{ ...UP, arm: arm(0.26, 1.78, -0.21, [0.45, 1, 0.75]), bar: [0, 1.78, -0.21] }, { ...UP, arm: arm(0.26, 1.985, -0.05, [0.45, 1, 0.75]), bar: [0, 1.985, -0.05] }],
  forearms: [{ ...OVER, arm: { ...OVER.arm, wrist: -28 }, bar: [0, 1.785, -0.03] }, { ...OVER, arm: { ...OVER.arm, wrist: 26 }, bar: [0, 1.865, -0.03] }],
  core: [{ ...OVER, side: -8, tip: -3, hip: [-0.05, 0.95, 0] }, { ...OVER, side: 8, tip: 3, hip: [0.05, 0.95, 0] }],
  back: [UP, { ...HOLD, arm: arm(0.45, 1.56, -0.06, [0.5, -1, -0.5]), bar: [0, 1.56, -0.03], spine: -5 }],
  quads: [OVER, { ...OVER, ...GIVE }],
  glutes: [OVER, { ...OVER, ...GIVE, hip: [0, 0.58, -0.24], pitch: 42 }],
  hamstrings: [OVER, { ...OVER, hip: [0, 0.91, -0.20], pitch: 52, head: -20 }],
  calves: [OVER, { ...OVER, hip: [0, 1.055, 0.035], leg: { ...LEG, a: [0.17, 0.19, 0], down: 42, toes: 42 } }],
};

export class Carry {
  constructor(stage) {
    this.stage = stage;
    this.word = new Word();
    this.word.visible = false;
    stage.around.add(this.word);
    // on: the page wants him to carry something. gone: his hands are empty. thrown: he pushed it away himself, so the next one waits for the next page. air: metres the word is above his hands, and fall: how fast it goes up.
    // dip: how far his knees have given in, 0 to 1. sway: how far he leans, in degrees. Both are springs with a speed of their own.
    Object.assign(this, { on: false, gone: true, thrown: false, how: BOTH, area: null, rep: 0, air: 0, fall: 0, dip: 0, dipV: 0, push: 0, sway: 0, swayV: 0 });
  }

  // Another word falls into his hands. The same word just stays there.
  take(text, how) {
    this.text = text;
    this.on = true;
    this.how = how;
    this.area = null;
    this.thrown = false;
    const was = this.word.key;
    this.word.write(text);
    if (was !== this.word.key) { this.gone = true; this.word.visible = false; }
  }

  // Lifts another word with one muscle again and again. Null goes back to holding his own.
  use(area, text = this.text) {
    if (!this.on) return;
    this.area = area;
    this.rep = 0;
    this.word.write(text);
    this.dipV += area ? 1.6 : 0.8;
  }

  // Lets go of it, on the way to a page without a word. Out of sight it's just gone.
  let(unseen) {
    this.on = false;
    this.area = null;
    if (!this.gone) this.fly(4.6);
    if (unseen) this.word.visible = false;
  }
  // Down first, and then he pushes it off the page
  async toss() {
    if (this.gone || this.stage.still) return;
    this.push = 0.62;
    await new Promise((r) => setTimeout(r, 190));
    this.push = 0;
    this.dipV = -7;
    this.thrown = true;
    this.fly(5.4);
  }
  fly(speed) { Object.assign(this, { gone: true, from: this.word.position.y - this.air, fall: speed }); }

  // How high the top of the word is, in metres
  get top() { return WAYS[this.how].bar[1] + this.word.size.y; }
  // What he is doing now. Arms are led by the hand in one pose and by the elbow in another, so poses with another name can't be mixed.
  get name() { return this.area ?? this.how; }
  pose(dt) {
    const { area, how, stage } = this, s = stage.uniforms.time.value, w = WAYS[how];
    if (area) return pose(mix(...LIFTS[area].map((l) => this.grip(l)), stage.still ? 1 : (1 - Math.cos((this.rep += dt) * Math.PI / 0.85)) / 2));
    // Too heavy for him today
    const shake = how === WEAK && !stage.still ? 1 : 0;
    return pose(this.grip({ ...w, head: this.air > 0.15 ? -26 : w.head, tip: w.tip + shake * (Math.sin(s * 1.3) * 3 + Math.sin(s * 27) * 0.5), side: w.side + shake * (Math.sin(s * 1.3 + 0.6) * 3 + Math.sin(s * 23) * 0.35) }));
  }
  // His hands go where there is a letter to hold. A Y is narrow at the bottom, so in its corner they would hold nothing.
  grip(w) {
    if (w.beside) return w;
    // The word leans a bit less than his chest, and from behind its letters are turned round
    const { word } = this, turned = word.slab.rotation.y ? -1 : 1, wide = turned * this.wide(w), lean = Math.sin((w.tip * 0.8 - w.side * 0.2) * Math.PI / 180), [mid] = w.bar;
    const put = (arm, side) => {
      const [x, y, z] = arm.g, [at, up] = word.hold((x * side - mid) / wide), to = at * wide;
      return { ...arm, g: [(mid + to) * side, y + up + to * lean, z] };
    };
    return w.R ? { ...w, R: { arm: put(w.R.arm, -1) } } : { ...w, arm: put(w.arm, 1), R: { arm: put(w.arm, -1) } };
  }
  // A bit narrower in a lift, or it leaves the page when he leans forward
  wide(p) { return (p.wide ?? 1) * (this.area ? 0.92 : 1); }
  bend(p) {
    const k = Math.max(this.dip, -0.12), to = (a, b) => a + (b - a) * k;
    return { ...p, hip: p.hip.map((x, i) => to(x, GIVE.hip[i])), pitch: to(p.pitch, GIVE.pitch), head: to(p.head, GIVE.head), side: p.side + this.sway };
  }

  // The word falls, and his legs are a spring underneath it
  step(dt) {
    if (this.stage.still) { Object.assign(this, { gone: !this.on, air: 0, fall: 0, dip: 0, dipV: 0, sway: 0, swayV: 0 }); this.word.visible = this.on; return; }
    if (this.on && this.gone && !this.thrown && (!this.word.visible || this.air > 1)) Object.assign(this, { gone: false, air: 1.5, fall: -1.2, dip: 0, dipV: 0 });
    if (!this.gone) this.word.visible = true;
    for (let left = dt; left > 0; left -= 0.008) {
      const d = Math.min(left, 0.008);
      if (this.gone) { this.fall -= 2 * d; this.air += this.fall * d; }
      else if (this.air > 0 || this.fall > 0) {
        this.fall -= 15 * d;
        this.air += this.fall * d;
        if (this.air <= 0) {
          const hit = -this.fall;
          this.air = this.fall = 0;
          this.dipV += hit * [1.35, 1.05, 0.7, 1.05][this.how];
          this.swayV += hit * (Math.random() - 0.5) * 14;
          if (hit > 0.7) this.onLand?.(hit);
        }
      }
      const was = this.dipV;
      this.dipV += ((this.push - this.dip) * 120 - this.dipV * 11) * d;
      this.dip += this.dipV * d;
      // When he comes up fast, the word leaves his hands for a moment
      if (!this.gone && !this.air && !this.push && was < -3.2 && this.dip < 0.12) { this.fall = -was * 0.42; this.air = 0.001; }
      this.swayV += (-this.sway * 60 - this.swayV * 6) * d;
      this.sway += this.swayV * d;
    }
    if (this.gone && this.air > 2.2) this.word.visible = false;
  }

  // He is about to move over to another pose, and the word moves with him
  mark() { this.last = this.now; }
  // Puts the word on his hands. `old` is how much of his last pose is still there, 1 to 0.
  hang(p, old) {
    const { word, stage } = this, { x, y } = word.size, wide = this.wide(p);
    // Seen from behind, the letters turn round too. That happens edge-on, where nobody can see it.
    word.slab.rotation.y = Math.cos(stage.view.yaw * Math.PI / 180) < 0 ? Math.PI : 0;
    if (this.gone) return void (word.position.y = this.from + this.air);
    const at = stage.rig.carry("chest", new THREE.Vector3(...(p.bar ?? HOLD.bar))), lean = new THREE.Vector3(1, 0, 0).applyQuaternion(stage.rig.rot.chest);
    const now = [...at.toArray(), (Math.atan2(lean.y, Math.hypot(lean.x, lean.z)) + (p.tip ?? 0) * Math.PI / 180) * 0.8, wide];
    this.now = now.map((v, i) => v + ((this.last?.[i] ?? v) - v) * old);
    const [px, py, pz, tilt, w] = this.now;
    word.position.set(px, py + this.air, pz);
    word.rotation.z = tilt + this.air * 0.05;
    word.slab.scale.set(x * w, y * (1 + (1 - w) * 0.4), 1);
  }

  // How squeezed a muscle of this length is during the lift, 0 to 1
  tight(i, length) {
    const { rig, info } = this.stage, key = `${this.area}|${info.size}`;
    if (!this.area) return 0;
    if (key !== this.tried) {
      this.tried = key;
      this.range = info.parts.map(() => [9, 0]);
      const twin = new Rig(info);
      for (let k = 0; k <= 6; k++) twin.solve(pose(mix(...LIFTS[this.area], k / 6))).measure().forEach((l, j) => { const r = this.range[j]; r[0] = Math.min(r[0], l); r[1] = Math.max(r[1], l); });
    }
    const [least, most] = this.range[i];
    return Math.min(Math.max((most - length) / Math.max(most - least, 0.03), 0), 1);
  }

  // How he stands between two reps. Muscles move away from the finger during a lift, so touching goes by this.
  get rest() { return new Rig(this.stage.info).solve(pose(WAYS[this.how])); }
}
