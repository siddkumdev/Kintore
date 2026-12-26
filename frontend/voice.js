// The coach's voice. Uses Bulbul through our backend, or the phone's own voice while that isn't there.
const clips = new Map();
let playing, busy = false, retryAt = 0, turn = 0;

async function clip(text, language) {
  const key = `${language}|${text}`;
  if (!clips.has(key)) {
    const r = await fetch("api/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, language }) });
    if (!r.ok) throw new Error(`voice ${r.status}`);
    clips.set(key, URL.createObjectURL(await r.blob()));
  }
  return clips.get(key);
}

export async function speak(text, language = "en-IN") {
  hush();
  const mine = turn;
  busy = true;
  if (Date.now() >= retryAt) {
    try {
      const url = await clip(text, language);
      if (mine !== turn) return;
      playing = new Audio(url);
      playing.onended = () => { if (mine === turn) busy = false; };
      return void (await playing.play());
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

// Still loading or saying a line
export const talking = () => busy || !!window.speechSynthesis?.speaking;

export function hush() {
  turn++;
  busy = false;
  playing?.pause();
  window.speechSynthesis?.cancel();
}
