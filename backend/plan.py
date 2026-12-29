"""POST /api/plan: Sarvam 105B picks 2 or 3 exercises for one muscle, new ones first."""
import json
import re

from .common import EQUIPMENT, EXERCISES, MUSCLES, BadReply, BadRequest, Cache, chat, choice, once, whole

LEVELS = ["new to the gym", "training for under a year", "training for a year or more"]
# sets and reps we fall back to, then the lowest and highest reps we accept from the model
GOALS = {"strength": (4, 6, 4, 8), "muscle": (3, 10, 8, 12), "fitness": (2, 15, 12, 20)}
MOST_SETS = [4, 5, 5]
SYSTEM = """You are a careful gym coach in India. The app teaches people exercises they have not tried yet.
Pick {count} exercises for one muscle from the list you get, best first. Use only ids from that list.
- Put exercises marked NEW first. Pick a done one only if there are not enough NEW ones that fit.
- Make them different from each other: other equipment or another movement.
- Someone who trains few days a week gets big movements that train a lot at once. With more days, smaller ones are fine too.
- Sets: 2 to {sets}. Reps for this goal: {low} to {high}. Exercises marked "timed" get seconds instead, 15 to 60.
Reply with only a JSON array, no other text: [{{"id": "...", "sets": 3, "target": "10 reps"}}]. A timed target looks like "30 sec"."""
cache = Cache(2000, 3600)


def owns(body):
    """What the visitor can train with: None is a full gym, [] is nothing."""
    owned = body.get("equipment")
    if owned is not None and not (isinstance(owned, list) and all(isinstance(k, str) and k in EQUIPMENT for k in owned)):
        raise BadRequest("equipment must be null or a list of known equipment")
    return owned


def read(body):
    level, days = whole(body, "level", 0, 2), whole(body, "days", 2, 5)
    goal, muscle = choice(body, "goal", GOALS), choice(body, "muscle", MUSCLES)
    done = body.get("done", [])
    if not isinstance(done, list) or len(done) > 500 or not all(isinstance(d, str) for d in done):
        raise BadRequest("done must be a list of exercise ids")
    return level, days, goal, muscle, set(done), owns(body)


def can_do(x, owned):
    """The same rule as canDo() in frontend/plan.js. None is a full gym, which doesn't need the stand-ins made for home."""
    if owned is None:
        return not x["home"]
    return all(any(k in owned or k == "bench" and "incline" in owned for k in need.split("|")) for need in x["needs"])


def dose(x, goal, level, entry):
    """The model's sets and target if they are sensible, or ours."""
    sets, reps, low, high = GOALS[goal]
    unit, count, low, high = ("sec", x["hold"], 15, 60) if x["hold"] else ("reps", reps, low, high)
    asked = re.fullmatch(rf"([0-9]{{1,3}}) {unit}", str(entry.get("target")))
    if type(entry.get("sets")) is int and 2 <= entry["sets"] <= MOST_SETS[level]:
        sets = entry["sets"]
    if asked and low <= int(asked[1]) <= high:
        count = int(asked[1])
    return sets, f"{count} {unit}"


def check(reply, options, done, goal, level):
    """The plan in the model's reply. Names and cues come from our own list, never from the model."""
    found = re.search(r"\[.*\]", reply, re.S)
    try:
        entries = json.loads(found[0]) if found else None
    except ValueError:
        entries = None
    picks = {}
    for entry in entries or []:
        x = options.get(str(entry.get("id"))) if isinstance(entry, dict) else None
        if x and x["id"] not in picks:
            sets, target = dose(x, goal, level, entry)
            picks[x["id"]] = {"id": x["id"], "name": x["name"], "cue": " ".join(x["cues"]), "sets": sets, "target": target}
    if len(picks) < 2:
        raise BadReply("fewer than 2 usable exercises")
    if done.issuperset(picks) and not done.issuperset(options):
        raise BadReply("nothing new, although there is something new to learn")
    return sorted(picks.values(), key=lambda p: p["id"] in done)[:3]


def plan(client, body, spend):
    level, days, goal, muscle, done, owned = read(body)
    options = {x["id"]: x for x in EXERCISES if x["muscle"] == muscle and x["level"] <= level and can_do(x, owned)}
    # People with other equipment get another plan, but only if that changes what they can do
    key = level, days, goal, muscle, frozenset(done & set(options)), frozenset(options)
    return once(("plan", key), lambda: cache.get(key) or make(client, spend, key, options))


def make(client, spend, key, options):
    level, days, goal, muscle, done, _ = key
    _, _, low, high = GOALS[goal]
    system = SYSTEM.format(count=min(3, len(options)), sets=MOST_SETS[level], low=low, high=high)
    lines = [f'{x["id"]}: {x["name"]}, equipment: {x["gear"]}, {"done" if x["id"] in done else "NEW"}{", timed" if x["hold"] else ""}' for x in options.values()]
    user = f"Person: {LEVELS[level]}, trains {days} days a week, goal: {goal}. Muscle: {muscle}.\n\nExercises:\n" + "\n".join(lines)
    # The app stops waiting after 8 seconds
    result = chat(client, spend, system, user, seconds=7, max_tokens=300, temperature=0.5,
                  check=lambda reply: check(reply, options, done, goal, level))
    cache.put(key, result)
    return result
