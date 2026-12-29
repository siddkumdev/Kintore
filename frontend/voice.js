// The coach's voice. Uses Bulbul through our backend, or the phone's own voice while that isn't there.
const clips = new Map(), player = new Audio();
let busy = false, retryAt = 0, turn = 0, now = null;

// Call this from a tap. iPhones only let a page speak later on if that same player, or the phone's voice, was first started by a tap.
export function wake() {
  player.src = "data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
  player.play().catch(() => {});
  window.speechSynthesis?.speak(new SpeechSynthesisUtterance(""));
}

// How loud a clip is, 0 to 1, about every 6 milliseconds. This only moves the water: the voice never waits for it.
const RATE = 44100, STEP = 256;
async function measure(blob) {
  const sound = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer())).getChannelData(0), out = new Float32Array(Math.ceil(sound.length / STEP));
  for (let i = 0; i < sound.length; i++) out[i / STEP | 0] += sound[i] * sound[i];
  const most = Math.sqrt(Math.max(...out)) || 1;
  return out.map((v) => Math.sqrt(v) / most);
}

async function make(text, language) {
  const r = await fetch("api/voice", { method: "POST", signal: AbortSignal.timeout(10000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, language }) });
  if (!r.ok) throw new Error(`voice ${r.status}`);
  const blob = await r.blob(), made = { url: URL.createObjectURL(blob) };
  measure(blob).then((loud) => (made.loud = loud), () => {});
  return made;
}
function clip(text, language) {
  const key = `${language}|${text}`;
  if (!clips.has(key)) clips.set(key, make(text, language).catch((e) => { clips.delete(key); throw e; }));
  return clips.get(key);
}
// Gets a line before it's needed, so he says it on time
export const prepare = (text, language) => { if (Date.now() >= retryAt) clip(text, language).catch(() => {}); };

export async function speak(text, language = "en-IN") {
  hush();
  const mine = turn;
  busy = true;
  if (Date.now() >= retryAt) {
    try {
      const c = await clip(text, language);
      if (mine !== turn) return;
      player.src = c.url;
      now = c;
      player.onended = () => { if (mine === turn) busy = false; };
      return void (await player.play());
    } catch (e) {
      if (mine !== turn) return;
      busy = false;
      if (e.name === "NotAllowedError") return;
      retryAt = Date.now() + 20000; // one bad moment shouldn't cost the whole workout its voice
    }
  }
  busy = false;
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = language;
  speechSynthesis.speak(u);
}

// How loud he is right now and at three moments just before, 0 to 1, or null when he is silent
export function loudness() {
  const t = performance.now() / 1000;
  if (busy) return now?.loud && !player.paused ? [0, 1, 2, 3].map((k) => now.loud[Math.floor(player.currentTime * RATE / STEP) - k * 5] ?? 0) : null;
  // The phone's own voice can't be measured, so this is a made-up rhythm
  return window.speechSynthesis?.speaking ? [0, 1, 2, 3].map((k) => Math.max(0, 0.3 + 0.45 * Math.sin((t - k * 0.03) * 19) * Math.sin((t - k * 0.03) * 2.7))) : null;
}

// Still loading or saying a line
export const talking = () => busy || !!window.speechSynthesis?.speaking;

export function hush() {
  turn++;
  busy = false;
  now = null;
  player.pause();
  window.speechSynthesis?.cancel();
}
