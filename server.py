"""Runs Kintore: serves the app and its four API routes. The routes themselves are in backend/.

python server.py [port]

It listens on this computer only. To put it online, set these environment variables:
  SARVAM_API_KEY  the key, if there is no .env file
  HOST=0.0.0.0    accept visitors from outside
  PORT            most hosts set this themselves
  TRUST_PROXY=1   only behind a host's proxy: tell visitors apart by the address the proxy adds
"""
import ipaddress
import json
import os
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from sarvamai import SarvamAI

from backend.ask import ask
from backend.common import BadRequest, Busy, Limiter
from backend.plan import plan
from backend.scan import scan
from backend.voice import voice

ROOT = Path(__file__).resolve().parent
# Each route and the largest request it accepts, in bytes
ROUTES = {"/api/plan": (plan, 50_000), "/api/voice": (voice, 10_000), "/api/ask": (ask, 10_000), "/api/scan": (scan, 2_000_000)}


def api_key():
    env = ROOT / ".env"
    found = re.search(r"^SARVAM_API_KEY=(\S+)", env.read_text("utf8"), re.M) if env.exists() else None
    return os.environ.get("SARVAM_API_KEY") or (found and found[1]) or sys.exit("Add SARVAM_API_KEY to .env first.")


def network(address):
    """Who to count a request for. One home gets a whole /64 of IPv6 addresses, so those count as one visitor."""
    try:
        ip = ipaddress.ip_address(address.split("%")[0])
    except ValueError:
        return "unknown"
    ip = getattr(ip, "ipv4_mapped", None) or ip
    return str(ip) if ip.version == 4 else str(ipaddress.ip_network((ip, 64), strict=False))


class App(SimpleHTTPRequestHandler):
    client = None
    limiter = Limiter()
    trust_proxy = False
    local_only = True
    timeout = 30  # drop connections that stop sending
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}  # some Windows PCs call it plain text, and then browsers don't run it

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def reply(self, status, data, headers={}):
        body, kind = (data, "audio/mpeg") if isinstance(data, bytes) else (json.dumps(data, ensure_ascii=False).encode(), "application/json")
        try:
            self.send_response(status)
            for name, value in {"Content-Type": kind, "Content-Length": str(len(body)), **headers}.items():
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(body)
        except ConnectionError:
            self.close_connection = True  # the visitor left before the answer was ready

    def visitor(self):
        # Anyone can write this header, so only the last address counts: our own proxy added that one
        sent = self.headers.get_all("X-Forwarded-For") if self.trust_proxy else None
        return network(sent[-1].split(",")[-1].strip() if sent else self.client_address[0])

    def read_body(self, limit):
        # Other websites can't send JSON here without asking the browser first, so they can't spend the credits
        size = self.headers.get("Content-Length") or ""
        if self.headers.get_content_type() != "application/json" or not re.fullmatch(r"[0-9]{1,9}", size) or not 0 < int(size) <= limit:
            self.close_connection = True
            raise BadRequest(f"send JSON of up to {limit} bytes")
        try:
            body = json.loads(self.rfile.read(int(size)))
        except (ValueError, RecursionError):
            body = None
        if not isinstance(body, dict):
            raise BadRequest("send a JSON object")
        return body

    def do_POST(self):
        # On our own computer, a website could point its own name at 127.0.0.1 to look like our page. Its name gives it away.
        if self.local_only and not re.fullmatch(r"(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?", self.headers.get("Host") or ""):
            self.close_connection = True
            return self.reply(403, {"error": "open the app at 127.0.0.1"})
        path = self.path.split("?")[0]  # hosts may add their own words after the ?
        if path not in ROUTES:
            self.close_connection = True
            return self.reply(404, {"error": "not found"})
        route, limit = ROUTES[path]
        try:
            body = self.read_body(limit)
            result = route(self.client, body, lambda kind: self.limiter.spend(kind, self.visitor()))
        except BadRequest as e:
            return self.reply(400, {"error": str(e)})
        except Busy as e:
            return self.reply(429, {"error": str(e)}, {"Retry-After": str(e.wait)})
        except Exception as e:
            # Not the whole error: it can hold what the visitor wrote
            print(f"{path} failed:", type(e).__name__, getattr(e, "status_code", None) or "", file=sys.stderr)
            return self.reply(502, {"error": "the coach is not available"})
        self.reply(200, result)


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # one phone opens the app with dozens of requests, and Python drops everything after the first 5 in line


def main():
    port = int(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PORT") or 5173)
    host = os.environ.get("HOST") or "127.0.0.1"
    App.client = SarvamAI(api_subscription_key=api_key(), timeout=30)
    App.trust_proxy = os.environ.get("TRUST_PROXY") == "1"
    App.local_only = host in ("127.0.0.1", "localhost", "::1")
    server = Server((host, port), partial(App, directory=ROOT / "frontend"))
    print(f"Kintore is running at http://{host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
