"""Runs Kintore on this computer: serves the app and recognises gym machines in photos with Gemma 4 on Sarvam.

python server.py [port]

For this computer only. Before putting /api/scan online, limit how often each visitor can call it.
"""
import base64, json, os, re, sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from sarvamai import SarvamAI

ROOT = Path(__file__).resolve().parent
MACHINES = json.loads((ROOT / "frontend" / "equipment.json").read_text("utf8"))
IDS = {m["id"] for m in MACHINES}
PROMPT = ("Which gym equipment is the main subject of this photo, closest to the camera? Reply with one id only.\n"
          + "\n".join(f'{m["id"]}: {m["name"]}, {m["looks"]}' for m in MACHINES)
          + "\nnone: no gym equipment, or something that is not in this list")
MAX_BYTES = 2_000_000


def api_key():
    env = ROOT / ".env"
    found = re.search(r"^SARVAM_API_KEY=(\S+)", env.read_text(), re.M) if env.exists() else None
    return os.environ.get("SARVAM_API_KEY") or (found and found[1]) or sys.exit("Add SARVAM_API_KEY to .env first.")


def read_photo(body):
    """The photo as a data URI, or ValueError if it is not a JPEG."""
    image = json.loads(body)["image"]
    head = "data:image/jpeg;base64,"
    if not isinstance(image, str) or not image.startswith(head) or not base64.b64decode(image[len(head):], validate=True).startswith(b"\xff\xd8\xff"):
        raise ValueError("not a JPEG")
    return image


def pick(reply):
    """The machine id in the model's reply, or None."""
    word = re.search(r"[a-z]+(?:-[a-z]+)*", (reply or "").lower())
    return word[0] if word and word[0] in IDS else None


def recognise(client, image):
    r = client.chat.completions_v2(model="gemma4", max_tokens=30, temperature=0, messages=[{"role": "user", "content": [
        {"type": "image_url", "image_url": {"url": image}}, {"type": "text", "text": PROMPT}]}])
    return pick(r.choices[0].message.content)


class App(SimpleHTTPRequestHandler):
    client = None

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        if self.path != "/api/scan":
            self.close_connection = True
            return self.reply(404, {"error": "not found"})
        # Only our own page can send JSON here, so other websites can't spend the credits
        if self.headers.get("Content-Type") != "application/json" or not 0 < size <= MAX_BYTES:
            self.close_connection = True
            return self.reply(400, {"error": "send a JPEG under 2 MB as JSON"})
        try:
            image = read_photo(self.rfile.read(size))
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {"error": "send a JPEG under 2 MB as JSON"})
        try:
            self.reply(200, {"id": recognise(self.client, image)})
        except Exception as e:
            print("scan failed:", type(e).__name__, file=sys.stderr)
            self.reply(502, {"error": "the scanner is not available"})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
    App.client = SarvamAI(api_subscription_key=api_key(), timeout=30)
    print(f"Kintore is running at http://127.0.0.1:{port}")
    ThreadingHTTPServer(("127.0.0.1", port), partial(App, directory=ROOT / "frontend")).serve_forever()
