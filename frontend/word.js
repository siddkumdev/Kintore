// The word he carries: letters cut out of a heavy slab. It is a stack of thin sheets, black and white in turn, so its sides look engraved.
import * as THREE from "three";
import { GLSL, ink } from "./ink.js";

// How wide the letters are drawn, and the space between two lines of them, in dots
const SHEETS = 14, WIDE = 1400, GAP = 30;
// As big as fits in this many metres
const ROOM = { w: 1, h: 0.8 };
// Barlow has a heavier weight than the fonts for the Indian languages
const font = (text, size) => `italic ${/[^\u0000-\u024f]/.test(text) ? 800 : 900} condensed ${size}px ${getComputedStyle(document.documentElement).getPropertyValue("--loud")}`;

const VERT = /* glsl */ `
out vec2 vUv;
flat out int vSheet;
void main() {
  vUv = uv;
  vSheet = gl_InstanceID;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, (.5 - float(gl_InstanceID) / ${SHEETS - 1}.) * .11, 1.);
}`;
const FRAG = /* glsl */ `
${GLSL}
uniform sampler2D letters;
in vec2 vUv;
flat in int vSheet;
void main() {
  float a = texture(letters, vUv).a;
  a = clamp((a - .5) / max(fwidth(a), 1e-4) + .5, 0., 1.);
  if (a < .05) discard;
  bool wet = under(), black = vSheet % ${SHEETS - 1} == 0 || vSheet % 2 == 0;
  color = shown(black ? (wet ? cNeon : cInk) : (wet ? cInk : cPaper), a);
}`;

// Every way to spread words over at most `most` lines
const splits = (words, most) => [[words.join(" ")], ...(most < 2 ? [] : words.slice(1).flatMap((_, i) => splits(words.slice(i + 1), most - 1).map((rest) => [words.slice(0, i + 1).join(" "), ...rest])))];

export class Word extends THREE.Group {
  constructor() {
    super();
    this.canvas = document.createElement("canvas");
    this.letters = new THREE.CanvasTexture(this.canvas);
    this.letters.anisotropy = 4;
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
    g.instanceCount = SHEETS;
    this.slab = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, glslVersion: THREE.GLSL3, side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { ...ink, letters: { value: this.letters } } }));
    this.slab.frustumCulled = false;
    this.add(this.slab);
    this.size = { x: ROOM.w, y: ROOM.h };
  }

  // Text gets the lines that make it biggest, unless that puts one giant word above a tiny line. A list is used as it is, one line each.
  write(text) {
    const key = [text].flat().join("\n").toUpperCase();
    if (key === this.key) return;
    this.key = key;
    this.cut(text);
    // The first word is cut again when its font is there
    if (!document.fonts.check(font(key, 100), key)) document.fonts.load(font(key, 100), key).then(() => { if (this.key === key) this.cut(text); }, () => {});
  }

  cut(text) {
    const g = this.canvas.getContext("2d"), rows = new Map();
    const set = (line, size) => { g.font = font(line, size); return g.measureText(line); };
    // Every line is as wide as the slab, like the words on an old poster
    const row = (line) => {
      if (!rows.has(line)) {
        const m = set(line, 200), size = 200 * WIDE / Math.max(m.actualBoundingBoxLeft + m.actualBoundingBoxRight, 1), n = set(line, size);
        rows.set(line, { line, size, left: n.actualBoundingBoxLeft, up: n.actualBoundingBoxAscent, high: n.actualBoundingBoxAscent + n.actualBoundingBoxDescent });
      }
      return rows.get(line);
    };
    const measure = (lines) => {
      const list = lines.map(row), high = Math.ceil(list.reduce((s, r) => s + r.high + GAP, -GAP)), x = Math.min(ROOM.w, ROOM.h * WIDE / high);
      return { list, high, x, y: x * high / WIDE };
    };
    const ways = (Array.isArray(text) ? [text] : splits(text.trim().split(/\s+/), 4)).map((lines) => measure(lines.map((l) => l.toUpperCase())));
    const even = ways.filter(({ list }) => { const sizes = list.map((r) => r.size); return Math.max(...sizes) < 4 * Math.min(...sizes); });
    const { list, high, x, y } = (even.length ? even : ways).reduce((a, b) => (b.x * b.y > a.x * a.y ? b : a));
    Object.assign(this.canvas, { width: WIDE, height: high });
    let top = 0;
    for (const r of list) { set(r.line, r.size); g.fillText(r.line, r.left, top + r.up); top += r.high + GAP; }
    // The canvas has another shape now, so the graphics card needs a new texture
    this.letters.dispose();
    this.letters.needsUpdate = true;
    this.size = { x, y };
  }
}
