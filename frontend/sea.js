// What is behind every page: paper above, or black in dark mode, and black water below with waves cut into it like the sea in an old engraving.
// The water is also the coach: what he says pushes the surface up and runs down through the waves.
const PAPER = "#f1f5ee", BLACK = "#0b0d0b", NEON = "#b4ff2b", HOT = "#ff6a2b", STEP = 8;
// under() in ink.js has the same waves, so equipment changes colour exactly at the surface
const wave = (x, y, t) => 12 * Math.sin(x * 0.013 + t * 0.55 + y * 0.006) + 6 * Math.sin(x * 0.029 - t * 0.4 + y * 0.017) + 2.5 * Math.sin(x * 0.071 + t * 0.9);
// How high the voice pushes a line at x: eight bumps next to each other, in the same places as in under()
const ridge = (bumps, x, w) => { let up = 0; for (let i = 0; i < 8; i++) { const d = (x / w - (i + 0.5) / 8) * 9; up += bumps[i] * Math.exp(-d * d); } return up; };

// top: how far the surface is from the top of the page, reach: how far down the waves can be seen, both in pixels. t: seconds. high: how high the waves are, 1 is calm
// said: the voice, newest first, as the heights of the bumps for every line. mid: where it shows during a set, when there is no surface. strict: the last reps
export function paint(canvas, { top, reach, t, dark, high = 1, said = [], mid = null, strict = false, w = canvas.clientWidth, h = canvas.clientHeight }) {
  const c = canvas.getContext("2d"), xs = Array.from({ length: Math.ceil(w / STEP) + 1 }, (_, i) => i * STEP);
  if (canvas.width !== w * 2 || canvas.height !== h * 2) Object.assign(canvas, { width: w * 2, height: h * 2 });
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.fillStyle = dark ? BLACK : PAPER;
  c.fillRect(0, 0, w, h);
  // Fills everything below a line of heights
  const below = (ys, to) => {
    c.fillStyle = BLACK;
    c.beginPath();
    xs.forEach((x, i) => c.lineTo(x, ys[i]));
    c.lineTo(xs.at(-1), to);
    c.lineTo(0, to);
    c.fill();
  };
  const loud = Math.min(1, Math.max(0, ...said.flatMap((b) => [...b])) / 26);
  below(xs.map((x) => top + wave(x, top, t) * high - (loud ? ridge(said[0], x, w) : 0)), h + 40);
  // A strict voice is rough, a friendly one rolls
  const rough = strict ? 0.4 : 0.13, color = strict && loud ? HOT : dark ? NEON : PAPER;
  // Each wave is one shape, thicker in some places. `i` counts down from the surface, `swing` is how much of the waves it follows
  const line = (y, half, i, swing, bumps) => {
    if (half < 0.1) return;
    const talks = loud && bumps, mids = xs.map((x) => y + wave(x, y, t) * high * swing - (talks ? ridge(bumps, x, w) * (1 - rough + rough * Math.sin(x * (0.19 + i * 0.013) + i * 2.4 + t * 5) * Math.sin(x * 0.047 - i)) : 0));
    const wide = xs.map((x) => half * (0.75 + 0.25 * Math.sin(x * 0.02 + y * 0.05 + t * 0.5)));
    // It hides what is behind it, so a loud word stands up like a mountain
    if (talks) below(mids, y + 34);
    c.fillStyle = color;
    c.beginPath();
    xs.forEach((x, k) => c.lineTo(x, mids[k] - wide[k]));
    for (let k = xs.length - 1; k >= 0; k--) c.lineTo(xs[k], mids[k] + wide[k]);
    c.fill();
  };
  if (mid !== null) return void (loud && Array.from({ length: 11 }, (_, i) => line(mid + (i - 10) * 8, 1.6 * Math.min(1, loud * 1.8), i, 0.3, said[10 - i])));
  // The deeper ones are thinner
  for (let y = top + (dark ? 0 : 7), i = 0; y < Math.min(top + reach * 2.8 + loud * 40, h + 20); y += 9, i++) line(y, 2.3 * Math.exp((top - y) / (reach + loud * 16)), i, 1, said[i + 1]);
}
