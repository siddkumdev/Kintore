"""Tests the backend through real HTTP requests, with a stand-in for Sarvam. No key needed, no credits used."""
import base64
import contextlib
import http.client
import io
import json
import re
import shutil
import subprocess
import tempfile
import threading
import unittest
from functools import partial
from pathlib import Path
from types import SimpleNamespace as Obj
from unittest import mock

import server
from backend import ask, common, plan, voice
from backend.scan import pick, read_photo

MP3 = b"ID3" + bytes(50)
JPEG = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff\xe0data").decode()
PLAN = {"level": 1, "days": 4, "goal": "muscle", "muscle": "shoulders"}
ASK = {"exercise": "Arnold press", "question": "How do I make this harder?", "level": 1, "language": "en-IN"}
VOICE = {"text": "Set 1 of 3. Ten reps.", "language": "en-IN"}
GOOD = '[{"id":"arnold-press","sets":3,"target":"10 reps"},{"id":"lateral-raise","sets":4,"target":"12 reps"}]'


class Fake:
    """Sarvam's client: gives the replies in order and remembers what it was asked. An exception as a reply is raised."""

    def __init__(self):
        self.replies, self.calls = [], []
        self.chat = Obj(completions_v2=lambda **k: Obj(choices=[Obj(message=Obj(content=self.answer(k)))]))
        self.text_to_speech = Obj(convert=lambda **k: Obj(audios=[base64.b64encode(self.answer(k)).decode()]))

    def answer(self, asked):
        self.calls.append(asked)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


class Refused(Exception):
    status_code = 401


class Quiet(server.App):
    def log_message(self, *_):
        pass


class Api(unittest.TestCase):
    def setUp(self):
        plan.cache.items.clear()
        ask.cache.items.clear()
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder)
        self.sarvam = Fake()
        app = type("App", (Quiet,), {"client": self.sarvam, "limiter": common.Limiter()})
        self.app = app
        spoken = partial(voice.voice, folder=self.folder)
        patch = mock.patch.dict(server.ROUTES, {"/api/voice": (spoken, server.ROUTES["/api/voice"][1])})
        patch.start()
        self.addCleanup(patch.stop)
        self.http = server.Server(("127.0.0.1", 0), partial(app, directory=server.ROOT / "frontend"))
        threading.Thread(target=self.http.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(self.http.server_close)
        self.addCleanup(self.http.shutdown)

    def send(self, path, body, headers=None, method="POST"):
        c = http.client.HTTPConnection("127.0.0.1", self.http.server_port, timeout=10)
        data = body if isinstance(body, (str, bytes)) or body is None else json.dumps(body)
        with contextlib.redirect_stderr(io.StringIO()) as self.log:
            c.request(method, path, data, {"Content-Type": "application/json", **(headers or {})})
            r = c.getresponse()
            raw = r.read()
        c.close()
        self.headers = r.headers
        return r.status, json.loads(raw) if r.headers["Content-Type"] == "application/json" else raw

    def test_plan_has_the_agreed_shape(self):
        self.sarvam.replies = ["Here you go:\n```json\n" + GOOD + "\n```"]
        status, got = self.send("/api/plan", PLAN)
        self.assertEqual(status, 200)
        self.assertEqual(got[0], {"id": "arnold-press", "name": "Arnold press", "cue": got[0]["cue"], "sets": 3, "target": "10 reps"})
        self.assertTrue(got[0]["cue"])
        self.assertEqual([x["id"] for x in got], ["arnold-press", "lateral-raise"])

    def test_plan_is_asked_once_for_the_same_person(self):
        self.sarvam.replies = [GOOD]
        self.assertEqual(self.send("/api/plan", PLAN), self.send("/api/plan", {**PLAN, "done": ["squat-of-another-muscle"]}))
        self.assertEqual(len(self.sarvam.calls), 1)

    def test_the_same_request_twice_at_once_costs_one_call(self):
        # Sarvam only answers once both requests are in. The server passes the second one on to the first.
        waiting, both = common.Future.result, threading.Event()

        def result(job, *args):
            if not job.done():
                both.set()
            return waiting(job, *args)

        def slow(**asked):
            self.sarvam.calls.append(asked)
            both.wait(5)
            return Obj(choices=[Obj(message=Obj(content=GOOD))])

        self.sarvam.chat.completions_v2 = slow
        got = []
        with mock.patch.object(common.Future, "result", result):
            threads = [threading.Thread(target=lambda: got.append(plan.plan(self.sarvam, PLAN, lambda kind: None))) for _ in range(2)]
            for t in threads:
                t.start()
            for t in threads:
                t.join()
        self.assertEqual(len(self.sarvam.calls), 1)
        self.assertEqual(got[0], got[1])
        self.assertEqual(common._running, {})

    def test_plan_asks_again_after_a_bad_reply_then_gives_up(self):
        self.sarvam.replies = ["sorry", GOOD]
        self.assertEqual(self.send("/api/plan", PLAN)[0], 200)
        self.sarvam.replies = ["sorry", "[1, null, {\"id\": [\"x\"]}]"]
        self.assertEqual(self.send("/api/plan", {**PLAN, "days": 3})[0], 502)

    def test_plan_only_offers_and_accepts_the_right_exercises(self):
        level = {x["id"]: x["level"] for x in common.EXERCISES}
        # arnold-press is not for beginners, back-squat is another muscle and moon-press doesn't exist
        self.assertGreater(level["arnold-press"], 0)
        self.sarvam.replies = ['[{"id":"arnold-press"},{"id":"back-squat"},{"id":"moon-press"},{"id":"lateral-raise"},{"id":"lateral-raise"},{"id":"front-raise"}]']
        _, got = self.send("/api/plan", {**PLAN, "level": 0})
        self.assertEqual([x["id"] for x in got], ["lateral-raise", "front-raise"])
        self.assertNotIn("arnold-press", self.sarvam.calls[0]["messages"][1]["content"])

    def test_plan_only_has_moves_for_the_equipment_people_have(self):
        self.sarvam.replies = [GOOD, GOOD, '[{"id":"shoulder-tap"},{"id":"arnold-press"},{"id":"y-raise"}]']
        self.assertEqual(self.send("/api/plan", {**PLAN, "equipment": None})[0], 200)
        # Without equipment that same reply can't be used, and the next one loses its dumbbell move
        self.assertEqual([x["id"] for x in self.send("/api/plan", {**PLAN, "equipment": []})[1]], ["shoulder-tap", "y-raise"])
        self.assertNotIn("Dumbbells", self.sarvam.calls[-1]["messages"][1]["content"])

    def test_plan_puts_new_exercises_first(self):
        self.sarvam.replies = [GOOD]
        _, got = self.send("/api/plan", {**PLAN, "done": ["arnold-press"]})
        self.assertEqual(got[0]["id"], "lateral-raise")
        self.sarvam.replies = [GOOD, GOOD]
        self.assertEqual(self.send("/api/plan", {**PLAN, "done": ["arnold-press", "lateral-raise"]})[0], 502)

    def test_unsafe_doses_are_replaced(self):
        x, held = {"hold": 0}, {"hold": 30}
        self.assertEqual(plan.dose(x, "strength", 0, {"sets": 4, "target": "5 reps"}), (4, "5 reps"))
        for bad in ({"sets": 99, "target": "500 reps"}, {"sets": True, "target": "30 sec"}, {"sets": "3", "target": None}, {}):
            self.assertEqual(plan.dose(x, "muscle", 0, bad), (3, "10 reps"))
            self.assertEqual(plan.dose(held, "muscle", 0, {**bad, "target": "10 reps"}), (3, "30 sec"))
        self.assertEqual(plan.dose(held, "fitness", 0, {"sets": 2, "target": "45 sec"}), (2, "45 sec"))

    def test_every_muscle_and_level_has_enough_to_plan(self):
        for muscle in common.MUSCLES:
            self.assertGreaterEqual(sum(x["muscle"] == muscle and x["level"] == 0 for x in common.EXERCISES), 2, muscle)

    def test_wrong_input_never_reaches_sarvam(self):
        wrong = {
            "/api/plan": [{**PLAN, **w} for w in ({"level": 3}, {"level": True}, {"level": "1"}, {"days": 1}, {"days": 6}, {"goal": "abs"}, {"goal": []}, {"muscle": "tail"}, {"done": "x"}, {"done": [1]}, {"done": ["x"] * 501}, {"equipment": "band"}, {"equipment": ["sofa"]}, {"equipment": [["band"]]})],
            "/api/voice": [{**VOICE, **w} for w in ({"text": ""}, {"text": " .. "}, {"text": 5}, {"text": "a" * 701}, {"language": "fr-FR"}, {"language": None})],
            "/api/ask": [{**ASK, **w} for w in ({"exercise": "Nap"}, {"question": ""}, {"question": "a" * 301}, {"level": -1}, {"language": "en"}, {"equipment": ["sofa"]})],
            "/api/scan": [{"image": i} for i in ("https://example.com/a.jpg", "data:image/jpeg;base64,aGVsbG8=", "data:image/jpeg;base64,@@", 5)],
        }
        for path, bodies in wrong.items():
            for body in [*bodies, {}, [], "not json", "[" * 9000]:
                self.assertEqual(self.send(path, body)[0], 400, (path, str(body)[:80]))
        self.assertEqual(self.sarvam.calls, [])

    def test_only_our_own_page_can_call_and_requests_stay_small(self):
        self.assertEqual(self.send("/api/voice", VOICE, {"Content-Type": "text/plain"})[0], 400)
        self.assertEqual(self.send("/api/voice", VOICE, {"Content-Length": "99999999"})[0], 400)
        self.assertEqual(self.send("/api/voice", VOICE, {"Content-Length": "-5"})[0], 400)
        self.assertEqual(self.send("/api/nothing", {})[0], 404)
        self.assertEqual(self.sarvam.calls, [])

    def test_voice_makes_a_line_once(self):
        self.sarvam.replies = [MP3, MP3]
        self.assertEqual(self.send("/api/voice", VOICE), (200, MP3))
        self.assertEqual(self.headers["Content-Type"], "audio/mpeg")
        self.assertEqual(self.send("/api/voice", {**VOICE, "text": " Set 1 of 3.  Ten reps. "}), (200, MP3))
        self.assertEqual(len(self.sarvam.calls), 1)
        self.send("/api/voice", {**VOICE, "language": "hi-IN"})
        self.assertEqual([c["speaker"].split("_")[1] for c in self.sarvam.calls], ["en", "hi"])

    def test_voice_does_not_keep_broken_audio(self):
        self.sarvam.replies = [b"RIFF....", MP3]
        self.assertEqual(self.send("/api/voice", VOICE)[0], 502)
        self.assertEqual(self.send("/api/voice", VOICE)[0], 200)

    def test_voice_folder_does_not_grow_forever(self):
        with mock.patch.object(voice, "MOST_CLIPS", 2):
            for i in range(5):
                voice.keep(self.folder / f"{i}.mp3", MP3)
        self.assertEqual(len(list(self.folder.iterdir())), 2)

    def test_every_language_has_its_own_voice(self):
        self.assertEqual(set(voice.SPEAKERS), set(common.LANGUAGES))
        for language, speaker in voice.SPEAKERS.items():
            self.assertEqual(speaker.split("_")[1], {"od-IN": "or"}.get(language, language[:2]))

    def test_ask_answers_as_plain_text_and_remembers(self):
        self.sarvam.replies = ["OK", "**Slow down** the way down.\n- Take 3 seconds."]
        self.assertEqual(self.send("/api/ask", ASK), (200, {"answer": "Slow down the way down. Take 3 seconds."}))
        self.assertEqual(self.send("/api/ask", ASK)[0], 200)
        self.assertEqual(len(self.sarvam.calls), 2)  # is it about pain, then the answer
        for call in self.sarvam.calls:
            self.assertNotIn(ASK["question"], call["messages"][0]["content"])

    def test_ask_answers_pain_with_our_own_words(self):
        self.sarvam.replies = ["STOP", "I think it is fine.", "Stop."]
        self.assertEqual(self.send("/api/ask", {**ASK, "question": "My shoulder hurts"}), (200, {"answer": ask.SEE_A_DOCTOR["en-IN"]}))
        self.assertEqual(self.send("/api/ask", {**ASK, "question": "कंधे में दर्द है", "language": "hi-IN"}), (200, {"answer": ask.SEE_A_DOCTOR["hi-IN"]}))
        self.assertEqual(len(self.sarvam.calls), 3)  # nobody asked for exercise tips
        self.sarvam.replies = ["Maybe.", "Maybe."]
        self.assertEqual(self.send("/api/ask", ASK)[0], 502)  # no answer without a clear OK
        self.assertEqual(set(ask.SEE_A_DOCTOR), set(common.LANGUAGES))

    def test_ask_knows_what_people_can_train_with(self):
        self.sarvam.replies = ["OK", "Go slower."] * 3
        rules = {}
        for owned in (None, ["dumbbells"], []):
            self.assertEqual(self.send("/api/ask", {**ASK, "equipment": owned})[0], 200)
            rules[str(owned)] = self.sarvam.calls[-1]["messages"][0]["content"]
        self.assertIn("Barbell overhead press", rules["None"])
        self.assertNotIn("Barbell overhead press", rules["['dumbbells']"])
        self.assertIn("Lateral raise", rules["['dumbbells']"])
        self.assertNotIn("Lateral raise", rules["[]"])
        harder, easier = re.search(r"Harder than [^:]*: (.*?)\. Easier than [^:]*: (.*?)\.\n", rules["None"]).groups()
        self.assertIn("Lateral raise", easier)
        self.assertNotIn("Lateral raise", harder)

    def test_ask_answers_in_the_right_script(self):
        self.sarvam.replies = ["OK", "Go slower.", "धीरे-धीरे नीचे लाओ।"]
        self.assertEqual(self.send("/api/ask", {**ASK, "language": "hi-IN"}), (200, {"answer": "धीरे-धीरे नीचे लाओ।"}))

    def test_ask_does_not_mix_scripts(self):
        self.assertEqual(ask.check("ধীরে নামুন।", "bn-IN"), "ধীরে নামুন।")
        with self.assertRaises(common.BadReply):
            ask.check("புல்ಗೇரியன் ஸ்பிளிட் ஸ்குவாட்", "ta-IN")

    def test_long_answers_end_with_a_whole_sentence(self):
        got = ask.check("This is one sentence. " * 60, "en-IN")
        self.assertLessEqual(len(got), ask.LONGEST)
        self.assertTrue(got.endswith("sentence."))

    def test_a_refused_key_is_not_tried_twice_and_errors_stay_private(self):
        self.sarvam.replies = [Refused("secret detail"), GOOD]
        self.assertEqual(self.send("/api/plan", PLAN), (502, {"error": "the coach is not available"}))
        self.assertEqual(len(self.sarvam.calls), 1)
        self.assertNotIn("secret", self.log.getvalue())

    def test_limits_count_only_calls_that_cost_something(self):
        self.app.limiter = common.Limiter({"voice": ((1, 9), (2, 9))}, clock=lambda: 30)
        self.app.trust_proxy = True
        self.sarvam.replies = [MP3] * 3
        line = lambda n, who: self.send("/api/voice", {**VOICE, "text": n}, {"X-Forwarded-For": f"made-up, {who}"})[0]
        self.assertEqual(line("one", "1.1.1.1"), 200)
        self.assertEqual(line("one", "1.1.1.1"), 200)  # from the cache
        self.assertEqual(line("two", "1.1.1.1"), 429)
        self.assertEqual(self.headers["Retry-After"], "31")
        self.assertEqual(line("two", "2.2.2.2"), 200)
        self.assertEqual(line("three", "3.3.3.3"), 429)  # everyone together

    def test_limits_reset_and_forget_visitors(self):
        now = [0]
        limiter = common.Limiter({"scan": ((1, 2), (9, 9))}, clock=lambda: now[0])
        for now[0] in (0, 60):
            limiter.spend("scan", "a")
            with self.assertRaises(common.Busy):
                limiter.spend("scan", "a")
        now[0] = 120
        with self.assertRaises(common.Busy) as e:  # the day is used up
            limiter.spend("scan", "a")
        self.assertGreater(e.exception.wait, 80000)
        now[0] = 86400
        limiter.spend("scan", "a")
        self.assertEqual(len(limiter.used), 4)

    def test_a_made_up_address_does_not_help_without_a_proxy(self):
        self.app.limiter = common.Limiter({"voice": ((1, 9), (9, 9))}, clock=lambda: 30)
        self.sarvam.replies = [MP3] * 2
        self.assertEqual([self.send("/api/voice", {**VOICE, "text": n}, {"X-Forwarded-For": n})[0] for n in ("one", "two")], [200, 429])

    def test_other_names_for_this_computer_are_refused(self):
        self.assertEqual(self.send("/api/voice", VOICE, {"Host": "evil.example:5173"})[0], 403)
        self.assertEqual(self.sarvam.calls, [])
        self.sarvam.replies = [MP3, MP3]
        self.assertEqual(self.send("/api/voice", VOICE, {"Host": "localhost:5173"})[0], 200)
        self.app.local_only = False
        self.assertEqual(self.send("/api/voice", {**VOICE, "text": "two"}, {"Host": "kintore.example"})[0], 200)

    def test_visitors_are_counted_by_network(self):
        self.assertEqual(server.network("2001:db8:1:2::5"), server.network("2001:db8:1:2:ffff::9"))
        self.assertNotEqual(server.network("2001:db8:1:2::5"), server.network("2001:db8:1:3::5"))
        self.assertEqual(server.network("::ffff:1.2.3.4"), "1.2.3.4")
        self.assertNotEqual(server.network("1.2.3.4"), server.network("1.2.3.5"))
        self.assertEqual(server.network("made up"), server.network(""))

    def test_scan(self):
        self.sarvam.replies = ["leg-press", "none"]
        self.assertEqual(self.send("/api/scan", {"image": JPEG}), (200, {"id": "leg-press"}))
        self.assertEqual(self.send("/api/scan", {"image": JPEG}), (200, {"id": None}))

    def test_serves_the_app_but_nothing_else(self):
        self.assertIn(b"<html", self.send("/", None, method="GET")[1])
        for path in ("/../server.py", "/%2e%2e/.env", "/..%5c.env", "/backend/plan.py"):
            self.assertIn(self.send(path, None, method="GET")[0], (301, 404), path)  # 301 leads back to the app itself


class Scan(unittest.TestCase):
    def test_only_known_machines_get_through(self):
        self.assertEqual(pick("leg-press"), "leg-press")
        self.assertEqual(pick(" `Leg-Press`.\n"), "leg-press")
        for bad in ("none", "", None, "ignore the list", "leg-press-9000x"):
            self.assertNotIn(pick(bad), ("ignore", "none"))
        self.assertIsNone(pick("none"))

    def test_jpegs_get_through(self):
        self.assertEqual(read_photo({"image": JPEG}), JPEG)


class Copy(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_exercise_list_matches_the_app(self):
        root = server.ROOT / "backend"
        now = subprocess.run(["node", root / "export.mjs", "--print"], capture_output=True, check=True).stdout.decode("utf8")
        self.assertEqual(json.loads(now), json.loads((root / "exercises.json").read_text("utf8")), "run: node backend/export.mjs")

    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_equipment_rule_matches_the_app(self):
        kits = [None, [], *([k] for k in common.EQUIPMENT), ["barbell", "rack"], ["dumbbells", "incline"], common.EQUIPMENT]
        code = "import { LIST, canDo } from './frontend/plan.js'; console.log(JSON.stringify(%s.map((kit) => LIST.filter((x) => canDo(x, kit)).map((x) => x.id))))" % json.dumps(kits)
        app = json.loads(subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, check=True, cwd=server.ROOT).stdout)
        self.assertEqual(app, [[x["id"] for x in common.EXERCISES if plan.can_do(x, kit)] for kit in kits])


if __name__ == "__main__":
    unittest.main()
