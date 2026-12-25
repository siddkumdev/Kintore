// English is the key: a language file maps each English line to its translation. Missing lines stay in English.
export const LANGUAGES = {
  en: "English", hi: "हिन्दी", bn: "বাংলা", kn: "ಕನ್ನಡ", ml: "മലയാളം", mr: "मराठी", od: "ଓଡ଼ିଆ", pa: "ਪੰਜਾਬੀ", ta: "தமிழ்", te: "తెలుగు", gu: "ગુજરાતી",
};
let words = {};
export async function setLanguage(code) {
  words = code === "en" || !(code in LANGUAGES) ? {} : await fetch(`lang/${code}.json`).then((r) => (r.ok ? r.json() : {}), () => ({}));
  document.documentElement.lang = code === "od" ? "or" : code;
}
export const t = (line, vars = {}) => (words[line] ?? line).replace(/\{(\w+)\}/g, (all, k) => vars[k] ?? all);
