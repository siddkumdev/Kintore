"""What every route shares: errors, the exercise list, a small cache, visitor limits and the call to Sarvam 105B."""
import json
import threading
import time
from collections import Counter, OrderedDict
from concurrent.futures import Future
from pathlib import Path

HERE = Path(__file__).resolve().parent
_data = json.loads((HERE / "exercises.json").read_text("utf8"))
MUSCLES = _data["muscles"]
EQUIPMENT = _data["equipment"]
EXERCISES = _data["exercises"]
LANGUAGES = {"en-IN": "English", "hi-IN": "Hindi", "bn-IN": "Bengali", "kn-IN": "Kannada", "ml-IN": "Malayalam", "mr-IN": "Marathi",
             "od-IN": "Odia", "pa-IN": "Punjabi", "ta-IN": "Tamil", "te-IN": "Telugu", "gu-IN": "Gujarati"}


class BadRequest(ValueError):
    """The visitor sent something we don't accept."""


class Busy(Exception):
    """A limit is used up. `wait` is how many seconds until it may work again."""

    def __init__(self, wait):
        super().__init__("too many requests")
        self.wait = wait


class BadReply(Exception):
    """The model's answer can't be used."""


def whole(body, key, low, high):
    value = body.get(key)
    if type(value) is not int or not low <= value <= high:  # True is an int in Python, so isinstance is not enough
        raise BadRequest(f"{key} must be a whole number from {low} to {high}")
    return value


def choice(body, key, options):
    value = body.get(key)
    if not isinstance(value, str) or value not in options:
        raise BadRequest(f"{key} is not one of the known values")
    return value


def text(body, key, limit):
    value = body.get(key)
    if not isinstance(value, str) or not any(c.isalnum() for c in value) or len(value) > limit:
        raise BadRequest(f"{key} must be text of up to {limit} characters")
    return " ".join(value.split())


class Cache:
    """Remembers the newest `size` answers, each for `seconds`."""

    def __init__(self, size, seconds):
        self.size, self.seconds = size, seconds
        self.items, self.lock = OrderedDict(), threading.Lock()

    def get(self, key):
        with self.lock:
            value, until = self.items.get(key, (None, 0))
            return value if until > time.monotonic() else None

    def put(self, key, value):
        with self.lock:
            self.items[key] = value, time.monotonic() + self.seconds
            self.items.move_to_end(key)
            while len(self.items) > self.size:
                self.items.popitem(last=False)


_running, _running_lock = {}, threading.Lock()


def once(key, make):
    """Runs make(), unless the same thing is being made right now: then waits for that and shares its result or error.
    The app draws twice while it loads, so it asks for every plan twice at the same moment."""
    with _running_lock:
        job = _running.get(key)
        mine = job is None
        if mine:
            job = _running[key] = Future()
    if mine:
        try:
            job.set_result(make())
        except Exception as e:
            job.set_exception(e)
        finally:
            with _running_lock:
                del _running[key]
    return job.result()


# How many Sarvam calls are allowed. Answers from a cache are free and don't count.
# "all per minute" stays under Sarvam's own limits: 60 for 105B, 150 for Bulbul and 50 for Gemma 4.
LIMITS = {
    #        one visitor        everyone
    #        minute  day        minute  day
    "chat":  ((25,   300),      (55,    3000)),
    "voice": ((90,   1500),     (140,   8000)),  # the app asks for all lines of a set at once
    "scan":  ((8,    80),       (45,    800)),
}


class Limiter:
    def __init__(self, limits=LIMITS, clock=time.time):
        self.limits, self.clock = limits, clock
        self.used, self.lock, self.minute = Counter(), threading.Lock(), None

    def spend(self, kind, visitor):
        """Counts one call, or raises Busy without counting it."""
        now = self.clock()
        minute, day = int(now // 60), int(now // 86400)
        with self.lock:
            if minute != self.minute:
                self.minute = minute
                self.used = Counter({k: n for k, n in self.used.items() if k[2:] in (("minute", minute), ("day", day))})
            keys = []
            for who, (per_minute, per_day) in zip((visitor, None), self.limits[kind]):
                keys += [((kind, who, "day", day), per_day, 86400), ((kind, who, "minute", minute), per_minute, 60)]
            for key, limit, length in keys:
                if self.used[key] >= limit:
                    raise Busy(int(length - now % length) + 1)
            self.used.update(key for key, _, _ in keys)


def chat(client, spend, system, user, *, check, seconds, max_tokens, temperature):
    """Asks Sarvam 105B until check() accepts the reply, twice at most and within `seconds`."""
    end = time.monotonic() + seconds
    for attempt in range(2):
        left = end - time.monotonic()
        if attempt and left < 2:
            break
        spend("chat")
        try:
            # Reasoning off: people are waiting, and the app gives a plan only 8 seconds
            r = client.chat.completions_v2(
                model="sarvam-105b", reasoning_effort="none", temperature=temperature, max_tokens=max_tokens,
                messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
                request_options={"timeout_in_seconds": left, "max_retries": 0})
            return check(r.choices[0].message.content or "")
        except Exception as e:
            error = e
            if getattr(e, "status_code", None) in (400, 401, 402, 403, 404, 422):  # asking again won't help
                break
    raise error
