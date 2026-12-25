"""Translates the app's text with Sarvam 105B into frontend/lang/<code>.json. Only asks for lines that are missing.

Run from the project folder: python design/translate.py [hi ta ...]
"""
import json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from sarvamai import SarvamAI

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "frontend" / "lang"
NAMES = {"hi": "Hindi", "bn": "Bengali", "kn": "Kannada", "ml": "Malayalam", "mr": "Marathi", "od": "Odia", "pa": "Punjabi", "ta": "Tamil", "te": "Telugu", "gu": "Gujarati"}

key = os.environ.get("SARVAM_API_KEY") or re.search(r"^SARVAM_API_KEY=(\S+)", (ROOT / ".env").read_text(), re.M)[1]
client = SarvamAI(api_subscription_key=key)
PROMPT = """You translate a gym coaching app from English to {language}, in its native script.
Use the simple, friendly {language} people speak in a gym. Keep instructions short and exact, because they are about safe posture.
Write exercise and equipment names (squat, deadlift, dumbbell, cable, plank) as gym-goers say them: the English word in {language} script.
Muscle names use the everyday {language} body word if there is one. "Back" is the body part. "Set" and "reps" are gym words. "New" is a badge.
Never leave a line in English letters, not even a single word or a button label.
Keep placeholders such as {{n}} exactly as they are.
You get a JSON object of numbered lines. Reply with only a JSON object with the same numbers and the translated lines."""


native = lambda s: any(c.isalpha() and ord(c) > 0x900 for c in s)


def translate(code, lines):
    marks = lambda s: sorted(re.findall(r"\{\w+\}", s))
    good = {}
    for _ in range(5):
        asked = {str(i): line for i, line in enumerate(l for l in lines if l not in good)}
        if not asked:
            break
        try:
            r = client.chat.completions_v2(model="sarvam-105b", reasoning_effort="none", temperature=0.4, max_tokens=8000, messages=[
                {"role": "system", "content": PROMPT.format(language=NAMES[code])}, {"role": "user", "content": json.dumps(asked)}])
            text = r.choices[0].message.content
            got = json.loads(text[text.index("{"):text.rindex("}") + 1])
        except Exception as e:
            print(code, type(e).__name__, flush=True)
            time.sleep(10)  # Sarvam limits requests per minute
            continue
        good.update({asked[k]: v for k, v in got.items() if k in asked and isinstance(v, str) and native(v) and marks(v) == marks(asked[k])})
    return good


def main():
    lines = json.loads(subprocess.run(["node", ROOT / "frontend" / "lines.mjs"], capture_output=True, check=True).stdout)
    OUT.mkdir(exist_ok=True)
    jobs, done = [], {}
    for code in sys.argv[1:] or NAMES:
        file = OUT / f"{code}.json"
        done[code] = {k: v for k, v in json.loads(file.read_text("utf8")).items() if native(v)} if file.exists() else {}
        missing = [l for l in lines if l not in done[code]]
        jobs += [(code, missing[i:i + 30]) for i in range(0, len(missing), 30)]
    with ThreadPoolExecutor(2) as pool:
        for (code, _), got in zip(jobs, pool.map(lambda j: translate(*j), jobs)):
            done[code].update(got)
    for code, words in done.items():
        kept = {l: words[l] for l in lines if l in words}
        (OUT / f"{code}.json").write_text(json.dumps(kept, ensure_ascii=False, indent=0), "utf8")
        print(code, f"{len(kept)}/{len(lines)}", flush=True)


main()
