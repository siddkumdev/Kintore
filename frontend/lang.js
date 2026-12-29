// English is the key: a language file maps each English line to its translation. Missing lines stay in English.
export const LANGUAGES = {
  en: "English", hi: "हिन्दी", bn: "বাংলা", kn: "ಕನ್ನಡ", ml: "മലയാളം", mr: "मराठी", od: "ଓଡ଼ିଆ", pa: "ਪੰਜਾਬੀ", ta: "தமிழ்", te: "తెలుగు", gu: "ગુજરાતી",
};

// The Indian fonts together are 3.5 MB, and people waited for all of them before the body appeared. So each language only loads its own,
// and the list of languages gets just the letters it needs, as a font called Names.
const SCRIPTS = { hi: "Devanagari", bn: "Bangla", kn: "Kannada", ml: "Malayalam", mr: "Devanagari", od: "Odia", pa: "Gurmukhi", ta: "Tamil", te: "Telugu", gu: "Gujarati" };
const LOUD = "wdth,wght@75,800", PLAIN = "wght@500";
const google = (scripts, style, text = "") => `https://fonts.googleapis.com/css2?${scripts.map((s) => `family=Anek+${s}:${style}`).join("&")}${text && `&text=${encodeURIComponent(text)}`}&display=swap`;
fetch(google([...new Set(Object.values(SCRIPTS))], LOUD, Object.keys(SCRIPTS).map((k) => LANGUAGES[k]).join(""))).then((r) => r.text()).then((css) => {
  document.head.append(Object.assign(document.createElement("style"), { textContent: css.replace(/font-family: '[^']+'/g, "font-family: Names") }));
}, () => {});
// Resolves once the browser knows the font, because the 3D word is cut out of its letters
const sheets = {};
const sheet = (href) => (sheets[href] ??= new Promise((done) => {
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: done, onerror: done }));
  setTimeout(done, 3000);
}));

let words = {};
export async function setLanguage(code) {
  const script = SCRIPTS[code];
  [words] = await Promise.all(script ? [fetch(`lang/${code}.json`).then((r) => (r.ok ? r.json() : {}), () => ({})), sheet(google([script], LOUD)), sheet(google([script], PLAIN))] : [{}]);
  document.documentElement.lang = code === "od" ? "or" : code;
}
export const t = (line, vars = {}) => (words[line] ?? line).replace(/\{(\w+)\}/g, (all, k) => vars[k] ?? all);
