// What is behind every page: paper above, or black in dark mode, and black water below with waves cut into it like the sea in an old engraving.
const PAPER = "#f1f5ee", BLACK = "#0b0d0b", NEON = "#b4ff2b", STEP = 20;
// under() in ink.js has the same waves, so equipment changes colour exactly at the surface
const wave = (x, y, t) => 12 * Math.sin(x * 0.013 + t * 0.55 + y * 0.006) + 6 * Math.sin(x * 0.029 - t * 0.4 + y * 0.017) + 2.5 * Math.sin(x * 0.071 + t * 0.9);

// top: how far the surface is from the top of the page, reach: how far down the waves can be seen, both in pixels. t: seconds
export function paint(canvas, { top, reach, t, dark }) {
  const w = canvas.clientWidth, h = canvas.clientHeight, c = canvas.getContext("2d"), xs = Array.from({ length: Math.ceil(w / STEP) + 1 }, (_, i) => i * STEP);
  if (canvas.width !== w * 2 || canvas.height !== h * 2) Object.assign(canvas, { width: w * 2, height: h * 2 });
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.fillStyle = dark ? BLACK : PAPER;
  c.fillRect(0, 0, w, h);
  c.fillStyle = BLACK;
  c.beginPath();
  for (const x of xs) c.lineTo(x, top + wave(x, top, t));
  c.lineTo(xs.at(-1), h + 40);
  c.lineTo(0, h + 40);
  c.fill();
  c.fillStyle = dark ? NEON : PAPER;
  c.beginPath();
  for (let y = top + (dark ? 0 : 7); y < Math.min(top + reach * 2.8, h + 20); y += 9) {
    // Each wave is one shape, thicker in some places, and the deeper ones are thinner
    const half = 2.3 * Math.exp((top - y) / reach), low = [];
    for (const x of xs) {
      const at = y + wave(x, y, t), wide = half * (0.75 + 0.25 * Math.sin(x * 0.02 + y * 0.05 + t * 0.5));
      if (x) c.lineTo(x, at - wide); else c.moveTo(x, at - wide);
      low.push(at + wide);
    }
    for (let i = xs.length - 1; i >= 0; i--) c.lineTo(xs[i], low[i]);
  }
  c.fill();
}
