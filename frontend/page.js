// The page people keep of a finished workout, as a picture: him with the workout's name, what he trained, and the moves.
import { paint } from "./sea.js";

// Everything is in half dots, so the picture is 1080 by 1920
const W = 540, H = 960, EDGE = 30, SHORE = 456, FEET = 816;
const PAPER = "#f1f5ee", INK = "#0b0d0b", NEON = "#b4ff2b", QUIET = "#a3ada4";

// date: day, month, year. page: the word and the number. rows: the muscles, `was` and `now` from 0 to 1. head and text: the words at the bottom
export function picture(stage, { dark, date, page, rows, head, text }) {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d"), css = getComputedStyle(document.documentElement), top = dark ? PAPER : INK;
  // Indian letters reach further down
  const latin = document.documentElement.lang === "en";
  const loud = (size) => `italic ${latin ? 900 : 800} condensed ${size}px ${css.getPropertyValue("--loud")}`, plain = (size) => `italic 500 ${size}px ${css.getPropertyValue("--text")}`;
  // `edge` keeps the waves off the words. Returns how wide they are.
  const say = (words, x, y, font, color, align = "left", edge = 0) => {
    Object.assign(c, { font, textAlign: align, fillStyle: color, strokeStyle: INK, lineWidth: edge, lineJoin: "round" });
    if (edge) c.strokeText(words, x, y);
    c.fillText(words, x, y);
    return c.measureText(words).width;
  };
  // A slanted box, like every bar and button in the app
  const slab = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.beginPath();
    for (const [a, b] of [[x + h / 4, y], [x + w + h / 4, y], [x + w, y + h], [x, y + h]]) c.lineTo(a, b);
    c.fill();
  };

  paint(canvas, { top: SHORE, reach: 90, t: 2, dark, w: W, h: H });
  c.drawImage(stage.photo(W, H, { box: { x: W * -0.26, y: 0, w: W * 1.24, h: H }, top: 100, foot: FEET, shore: SHORE, roll: 2, dark }), 0, 0, W, H);

  const day = say(date[0], EDGE, 76, loud(58), top);
  say(date[1], EDGE + day + 9, 53, plain(18), top);
  say(date[2], EDGE + day + 9, 75, plain(18), top);
  const number = say(page[1], W - EDGE, 76, loud(58), top, "right");
  say(page[0], W - EDGE - number - 9, 75, plain(18), top, "right");

  rows.forEach(({ name, note, was, now }, i) => {
    const x = 330, y = 530 + i * 76, w = W - EDGE - x;
    say(name.toUpperCase(), x, latin ? y : y - 5, loud(latin ? 33 : 28), PAPER, "left", 6);
    slab(x, y + 9, w, 13, PAPER);
    slab(x + 1.5, y + 10.5, w - 3, 10, INK);
    slab(x + 1.5, y + 10.5, (w - 3) * now, 10, NEON);
    slab(x + 1.5, y + 10.5, (w - 3) * was, 10, PAPER);
    say(note, x, y + 40, plain(16), PAPER, "left", 5);
  });

  say(head.toUpperCase(), EDGE, 868, loud(28), PAPER, "left", 6);
  // Up to three lines, next to the name of the app
  c.font = plain(15);
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (c.measureText(next).width < 320) lines[lines.length - 1] = next;
    else if (lines.length < 3) lines.push(word);
    else { lines[2] += "…"; break; }
  }
  lines.forEach((line, i) => say(line, EDGE, 892 + i * 20, plain(15), QUIET));
  slab(368, 882, W, 50, NEON);
  say("KINTORE", W - EDGE, 919, loud(36), INK, "right");
  return canvas;
}
