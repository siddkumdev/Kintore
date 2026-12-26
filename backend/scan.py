"""POST /api/scan: Gemma 4 on Sarvam names the gym machine in a photo. Photos are never stored, because other people may be in them."""
import base64
import json
import re

from .common import HERE, BadRequest

MACHINES = json.loads((HERE.parent / "frontend" / "equipment.json").read_text("utf8"))
IDS = {m["id"] for m in MACHINES}
PROMPT = ("Which gym equipment is the main subject of this photo, closest to the camera? Reply with one id only.\n"
          + "\n".join(f'{m["id"]}: {m["name"]}, {m["looks"]}' for m in MACHINES)
          + "\nnone: no gym equipment, or something that is not in this list")
HEAD = "data:image/jpeg;base64,"


def read_photo(body):
    """The photo as a data URI, or BadRequest if it is not a JPEG."""
    image = body.get("image")
    try:
        if isinstance(image, str) and image.startswith(HEAD) and base64.b64decode(image[len(HEAD):], validate=True).startswith(b"\xff\xd8\xff"):
            return image
    except ValueError:
        pass
    raise BadRequest("send a JPEG under 2 MB as JSON")


def pick(reply):
    """The machine id in the model's reply, or None."""
    word = re.search(r"[a-z]+(?:-[a-z]+)*", (reply or "").lower())
    return word[0] if word and word[0] in IDS else None


def scan(client, body, spend):
    image = read_photo(body)
    spend("scan")
    r = client.chat.completions_v2(model="gemma4", max_tokens=30, temperature=0, messages=[{"role": "user", "content": [
        {"type": "image_url", "image_url": {"url": image}}, {"type": "text", "text": PROMPT}]}], request_options={"timeout_in_seconds": 20, "max_retries": 1})
    return {"id": pick(r.choices[0].message.content)}
