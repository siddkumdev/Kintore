"""Calls every route's code with the real Sarvam API, to see that it works and how long it takes. Uses about 30 calls.

python -m backend.check [photo.jpg]

Listen to the clips it saves in backend/cache/check/: nobody can hear from a test whether a voice sounds right.
"""
import base64
import json
import shutil
import sys
import time
from pathlib import Path

from sarvamai import SarvamAI

from server import api_key

from .ask import ask
from .common import HERE, LANGUAGES, MUSCLES
from .plan import plan
from .scan import scan
from .voice import voice


def main():
    sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles often can't print Indian scripts
    client, failed = SarvamAI(api_subscription_key=api_key(), timeout=30), 0

    def run(name, call, show):
        nonlocal failed
        start = time.monotonic()
        try:
            shown = show(call())
        except Exception as e:
            failed += 1
            shown = f"FAILED {type(e).__name__} {getattr(e, 'status_code', '')} {getattr(e, 'body', e)}"
        print(f"{time.monotonic() - start:5.1f}s  {name}: {shown}", flush=True)

    free = lambda kind: None
    for i, muscle in enumerate(MUSCLES):
        body = {"level": i % 3, "days": 2 + i % 4, "goal": ["strength", "muscle", "fitness"][i % 3], "muscle": muscle, "done": [], "equipment": [None, [], ["dumbbells", "band"]][i % 3]}
        run(f"plan {muscle}", lambda: plan(client, body, free), lambda p: ", ".join(f'{x["id"]} {x["sets"]}x{x["target"]}' for x in p))
    for question in ("Make it harder", "My shoulder hurts when I do this", "Who won the cricket match?"):
        run(f"ask '{question}'", lambda: ask(client, {"exercise": "Arnold press", "question": question, "level": 0, "language": "en-IN"}, free), lambda a: a["answer"])
    folder = HERE / "cache" / "check"
    shutil.rmtree(folder, ignore_errors=True)  # so that every run really asks Bulbul
    folder.mkdir(parents=True)
    for language, name in LANGUAGES.items():
        file = HERE.parent / "frontend" / "lang" / f"{language[:2]}.json"
        line = "Three more. Don't slow down."
        words = json.loads(file.read_text("utf8")) if file.exists() else {}
        body = {"text": words.get(line, line), "language": language}
        run(f"voice {name}", lambda: voice(client, body, free, folder), lambda audio: f"{(folder / f'{name}.mp3').write_bytes(audio)} bytes")
    if len(sys.argv) > 1:
        image = "data:image/jpeg;base64," + base64.b64encode(Path(sys.argv[1]).read_bytes()).decode()
        run("scan", lambda: scan(client, {"image": image}, free), str)
    print("Everything answered." if not failed else f"{failed} failed.")
    sys.exit(bool(failed))


if __name__ == "__main__":
    main()
