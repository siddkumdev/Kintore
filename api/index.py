"""Vercel runs this file for every /api/ request, and serves the rest straight from frontend/. See vercel.json."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("VOICE_CACHE", "/tmp/voice")  # the only folder Vercel lets us write to

from sarvamai import SarvamAI

from server import App, api_key


class handler(App):
    client = SarvamAI(api_subscription_key=api_key(), timeout=30)
    local_only, trust_proxy = False, True

    def do_GET(self):
        self.reply(404, {"error": "not found"})

    do_HEAD = do_GET
