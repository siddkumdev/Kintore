import os
import sys
from pathlib import Path

from sarvamai import SarvamAI

# Windows consoles often can't print Indian scripts in their default encoding
sys.stdout.reconfigure(encoding="utf-8")

# shortcut: reads plain KEY=value lines only, switch to python-dotenv if .env needs quotes or comments
for line in Path(__file__).with_name(".env").read_text().splitlines():
    key, sep, value = line.partition("=")
    if sep:
        os.environ.setdefault(key.strip(), value.strip())

client = SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"])

response = client.chat.completions_v2(
    model="sarvam-105b",
    messages=[{"role": "user", "content": "Say hello in Hindi, Tamil and English, one line each."}],
)
print(response.choices[0].message.content)
