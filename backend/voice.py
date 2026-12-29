"""POST /api/voice: Bulbul says a line. Every line is generated once, then replayed from backend/cache/."""
import base64
import hashlib
import os
import threading
from pathlib import Path

from .common import HERE, LANGUAGES, BadReply, choice, once, text

MODEL = "bulbul:v4-flash"
# One voice per language, the liveliest one Bulbul has for it. Names: https://docs.sarvam.ai/api-reference/text-to-speech/convert
SPEAKERS = {
    "en-IN": "ashwin_en_sports_energetic", "hi-IN": "ratan_hi_sports", "bn-IN": "arnab_bn_conversation", "kn-IN": "chetan_kn_conversation",
    "ml-IN": "midhun_ml_companion", "mr-IN": "nilesh_mr_conversation", "od-IN": "niranjan_or_companion", "pa-IN": "anand_pa_conversation",
    "ta-IN": "aravind_ta_ads", "te-IN": "charan_te_companion", "gu-IN": "bhavik_gu_conversation",
}
LONGEST = 700  # a little more than the longest answer from ask.py
FOLDER = Path(os.environ.get("VOICE_CACHE") or HERE / "cache")
MOST_CLIPS = 4000


def file_for(line, language, folder):
    return folder / (hashlib.sha256("|".join((MODEL, SPEAKERS[language], line)).encode()).hexdigest()[:32] + ".mp3")


def keep(file, audio):
    """Saves a clip. The coach still speaks if the disk is full or read-only."""
    try:
        file.parent.mkdir(exist_ok=True)
        part = file.with_suffix(f".{os.getpid()}-{threading.get_ident()}")
        part.write_bytes(audio)
        part.replace(file)  # nobody can read a half-written clip
        clips = sorted(file.parent.glob("*.mp3"), key=lambda f: f.stat().st_mtime)
        for old in clips[:-MOST_CLIPS]:
            old.unlink()
    except OSError as e:
        print("could not save a voice clip:", e)


def voice(client, body, spend, folder: Path = FOLDER):
    line, language = text(body, "text", LONGEST), choice(body, "language", LANGUAGES)
    file = file_for(line, language, folder)
    return once(file, lambda: make(client, spend, line, language, file))


def make(client, spend, line, language, file):
    try:
        return file.read_bytes()
    except OSError:
        pass
    spend("voice")
    r = client.text_to_speech.convert(
        text=line, language_code=language, speaker=SPEAKERS[language], model=MODEL, output_audio_codec="mp3", speech_sample_rate=24000,
        enable_preprocessing=True, request_options={"timeout_in_seconds": 9, "max_retries": 1})  # the app stops waiting after 10
    audio = base64.b64decode(r.audios[0]) if r.audios else b""
    if not (audio[:3] == b"ID3" or len(audio) > 1 and audio[0] == 0xFF and audio[1] & 0xE0 == 0xE0):
        raise BadReply("not an MP3")
    keep(file, audio)
    return audio
