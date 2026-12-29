# Kintore project brief

Read this before changing anything. It is for both of us and for our coding agents.

## What we are building

An AI gym coach for beginners and regulars who want to try new exercises or train new muscle groups. A short quiz learns the user's experience, how often they train and their goal. The user taps a muscle on a body map and gets exercises that suit them.

This is what we told the organisers in Checkpoint 1, so it has to be true by the final submission:

- **Sarvam 105B** builds the plan from the quiz answers.
- **Bulbul** is a voice coach in the user's headphones that talks them through each set.

The point of the app is **learning new exercises**, not logging workouts. When a choice is unclear, pick the option that teaches the user something new.

## Planned features

Agreed, but not built:

- **Android app:** wrap the web app with Capacitor once the screens settle.

These are still open, so ask before building them:

- More game features beyond the ones in "Current state".

The quiz asks about training experience and does **not** ask about ethnicity. It does not change which exercises suit someone.

## UI direction

- **A phone app.** Design for a phone held upright. It should never feel like a website, and it must stay uncluttered.
- **An old anatomy book with the menus of a game.** Chosen on Dec 27, because the old look felt like every other fitness app. The big slanted words come from Persona 3 Reload, and the 3D body is drawn in ink like an engraving, with Latin names and figure numbers.
- **He carries the word.** Chosen on Dec 27, because the app looked like a poster and behaved like one. Today's workout is a heavy 3D word in his hands. Touch a muscle and he lifts its name with that muscle. When a page opens the word drops into his hands, and Start makes him push it off the page. After a workout he holds its name up like a trophy.
- **The streak shows in his body.** After days off he bends and shakes under the word. Normally he uses two hands, and after 7 days in a row one hand is enough.
- **The water is the coach.** Black water with engraved waves fills the bottom of every page. The coach's voice pushes it up: soft hills when he is friendly, sharp and orange in the last three reps. Everything people read or tap is in the water, light on black. `layout()` in `frontend/app.js` decides how high it stands.
- **No cuts.** There is one body on one page. The camera flies to its next place, the poses melt into each other, and the water rises over him on pages without a body.
- **He draws himself.** When the app opens, ink runs along his muscles until he is complete, in about two seconds.
- **Two bodies people can tell apart.** The female one has her own proportions and tied-up hair, because until Dec 27 both looked like the same man. When someone picks the other body, the old one goes at once and the new one draws itself.
- **A page to keep.** Every finished workout is a numbered page of the user's own anatomy book, listed in Profile. Share turns it into a picture of 1080 by 1920.
- **No new sounds or vibration.** They were offered on Dec 27 and not picked.
- **Two voices:** heavy slanted capitals (Barlow Condensed) for names and things to tap, a plain font (Instrument Sans) for everything that explains. Indian languages use Anek for both. Buttons are words. No icons, cards or rounded corners.
- **Light, then dark to train.** Above the water the page is paper. When a set starts, the water rises over the whole page, and it goes back down for the rest. Seen from the gym floor, dark means work and light means rest.
- **Dark mode:** the app follows the phone until people choose Light or Dark in Settings. In dark mode the page is black, and his word and the waves are neon. The body is white in both, because it was hard to see as white lines on black.
- **The home screen** is the body with the menu beside it: Start, Learn, Scan, Create, Profile, Settings. The word he carries says what today is about. `dayPlan()` in `frontend/plan.js` picks it, and today's muscles pulse. Drag over the body to try the muscles, tap one for its exercises, drag beside it to turn it.
- **The highlighted word is the next thing to do:** Start on a training day, Learn on a rest day. From 6 pm it turns orange if the streak is about to end.
- **Calm, not flashy.** Nobody looks at the phone during a set, so the start and the end of a workout matter most. No explosions and no full-screen effects. For people who turned animations off on their phone, nothing falls, shakes or flies.
- **Progress is a drawing.** A muscle starts as a pencil sketch, and every rep inks in a bit more until it is finished, after about 11 workouts. It is a rough guess that is fun to watch, not a measurement, so never present it as one.
- **A reason to open it daily:** one new move a day, a streak that also counts learning on rest days, and trained muscles that stay tinted for a week.
- **Colours:** paper `#f1f5ee`, black `#0b0d0b`, neon `#b4ff2b`, orange `#ff6a2b`. Neon is a highlighter behind black words, never text on paper. On black it can also be his word and the waves. On a muscle, neon always means stretched and orange always means squeezed.
- **Languages:** English first, plus the 10 Indian languages Bulbul speaks.
- Only commit artwork whose licence allows it. The 3D figures are our own work, so they are fine.

## Hackathon rules that affect the code

- Sarvam Year-End Hackathon, **Hit the Gym** track, team of 2.
- The countdown on the hackathon page ends at **midnight IST at the end of Dec 29, 2026**. Aim to submit that evening.
- Judges decide 90% of the score, the leaderboard 10%. One flow that works every time beats many half-working features.
- Judges look at five things: does it work, Sarvam depth, usefulness, originality and polish.
- Leaderboard points: 10 for each of the first 3 Sarvam products a feature really uses, then 5 each. 2 for each Indian language that works, up to 10 languages. 10 for a live link, 10 for a demo video, 5 for a clear README.
- The repo stays public. Commit every day from Dec 25 to Dec 29.
- The final submission needs a README with setup steps and a working link or demo video.
- The final form and a form to name the team are posted on Discord. Both of us must have registered on Luma.
- **Submitted on Dec 29 at 21:16.** The judges open the live app, the repo and `docs/demo.mp4`, so keep all three working until the winners are announced. Every push to `main` goes straight to the live app, so test it first.

## Who owns what

| Part | Folder | Owner |
|---|---|---|
| Frontend | `frontend/` | Frontend teammate |
| Sarvam calls and API | `backend/`, `api/`, `vercel.json`, `server.py`, `test_server.py` | Backend teammate |

The frontend side never builds API routes. It builds what the user sees, calls the routes below, and falls back when one is missing.

Stay in your own folder. If a change needs the other side, agree on it first, then update this file in the same commit.

## Current state

- **Works:** onboarding (language, then five questions that the 3D body acts out, then a first move to learn), 3D male and female body, 112 animated exercises, routines that fit the user's equipment (full gym, a list of what they own, or none), creating and editing your own workouts, set-by-set workout with a rep counter, daily move, streak, levels (in Profile), 11 languages, rest timer, light and dark mode, a drawing of the body that fills in with every rep, a word he carries and lifts, waves that move with the coach's voice, a book with a page for every finished workout, and a ghost of your last workout that you try to beat by one rep. A workout is saved after every set, so people can continue it after a wrong swipe or when the phone closed the page. People start each set themselves and work at their own pace: the figure learns their speed from how long a set took. Its rep count is only an estimate, so the rest screen lets them correct it. Progress is saved in the browser.
- **Coach personality:** a friendly gym buddy who gets strict for the last three reps. All lines are in `frontend/coach.js`.
- **Coach's voice, decided on Dec 26:** English uses `ashwin_en_sports_energetic`, chosen from 26 voices. Keep it. The voices for the other 10 languages are not decided yet, because nobody has listened to them. On Dec 28 Sarvam's speech to text understood nearly every word of all 11, so the words are right, but a test can't tell whether a voice sounds good. It understood Ashwin just as well in the other 10 languages, so one coach for every language is possible. Listen first, then change `SPEAKERS`.
- **Backend:** all four routes are built and the app uses them. On Dec 29 `python -m backend.check` ran with the real key: plans for all 11 muscles, 11 voices, 3 questions and a photo, each answered in under a second. Listen to the 11 clips it saves: only the English voice has been heard and approved.
- **When Sarvam fails:** the app picks the exercises itself and uses the phone's own voice, which may not speak every language. One failed request is enough, and after 20 seconds the app tries Sarvam again.
- **Translations:** `sarvam-105b` translated the app's text into 10 languages. On Dec 29 it translated every line back without seeing the original, and about 220 wrong or unclear lines were corrected by hand, such as "wrist" instead of "elbow". Nobody who speaks the languages has read them yet.
- **Demo video:** `docs/demo.mp4`, made on Dec 29 from the real app and narrated by Ashwin. The README links to it on GitHub Pages.
- **Scan a machine:** Gemma 4 (`gemma4`, Token Factory) names the machine in under a second, then the photo turns into our 3D version. In a test on 11 photos at 3 qualities it got 29 of 33 right, so the user can always correct it. It can show 25 kinds of equipment. The 3D machine is ours, not a copy of the one in the photo.
- **Public link:** https://kintore-pied.vercel.app/ is the full app, for judges and everyone else. Vercel builds `main` again after every push, on the frontend teammate's free account, where the API key is saved as an environment variable. If the key changes, change it there too and deploy again. The server runs in Mumbai (`regions` in `vercel.json`): from Washington, Vercel's default, the coach's first words took about 4 seconds instead of 1.3. Tested there on Dec 29 at phone size: plans, voice, questions, scanning and all user journeys. Not tested on a real phone.
- **Old link:** https://siddkumdev.github.io/Kintore/ sends people to the new one. GitHub Pages can't run the backend, but still serves the demo video.
- **Missing:** the Android app.

## How the 3D figure works

| File | Job |
|---|---|
| `design/figure/anatomy.py` | Where each muscle starts and ends, and how the female body differs at each height |
| `design/figure/build.py` | Blender script that sculpts, rigs and exports `frontend/models/` |
| `frontend/rig.js` | Turns a pose into bone positions, moves him from one pose to the next joint by joint, and measures each muscle's length |
| `frontend/exercises.js` | All exercises: muscles, tips, key poses and equipment |
| `frontend/coach.js` | What the coach says and when |
| `frontend/props.js` | Gym equipment |
| `frontend/ink.js` | How the 3D parts are drawn: black ink lines on white. Equipment turns into white lines on black under water and in dark mode |
| `frontend/sea.js` | The paper, the black water and its waves behind every page. Its waves must stay the same as `under()` in `ink.js`, and `sea.test.js` checks that |
| `frontend/stage.js` | The figure, its colours and the camera. `to` is where the picture belongs on the page |
| `frontend/carry.js` | How he carries and lifts the word: a pose for every streak and every muscle, which letters his hands hold, and what happens when it lands |
| `frontend/word.js` | The 3D letters of that word |
| `frontend/page.js` | The picture people share after a workout |
| `frontend/voice.js` | Plays the coach, and measures how loud he is for the waves |
| `frontend/labels.js` | Muscle names, with thin lines to the muscles |
| `frontend/morph.js` | Turns the photo into the 3D machine |
| `frontend/equipment.json` | Machines the scanner knows and the exercises for each |
| `design/sheet.html` | Shows any exercise at any moment, to check poses by eye |

- **To add an exercise,** copy a similar line in `exercises.js`. Set `gear` and, for anything extra such as a bench, `with`, because that decides who sees it. Then check it: run `python -m http.server 5180` in the project folder and open `http://127.0.0.1:5180/design/sheet.html?ids=back-squat&t=0,0.25,0.48`.
- **Shoulder muscles** (chest, lats, shoulders) hang on guides strung between the trunk and the arm, so they pull tight when the arm goes up. The shoulder muscle itself wraps the joint, and its far half moves with the arm. Settings are in `SHOULDER` and `WRAP` in `build.py`.
- **Hair** is a group of its own, `hair`. It isn't a muscle: `stage.js` draws it as black ink with light strands.
- **To rebuild the figure,** run `blender --background --python design/figure/build.py -- male frontend/models`, then the same with `female`. It takes about a minute. `rig.test.js` checks the result. The surface shape comes from the sculpt. `stage.js` draws ink lines along the fibres and fills the creases with black, using values the script stores for each point.
- **After changing text the user sees,** run `python design/translate.py`. It only sends new lines to Sarvam.

## How the backend works

`server.py` serves the app and hands each request to a file in `backend/`. It needs only Python and `sarvamai`. On Vercel, `api/index.py` does the same for `/api/`, and Vercel serves `frontend/` itself. `vercel.json` has the settings.

| File | Job |
|---|---|
| `plan.py`, `voice.py`, `ask.py`, `scan.py` | One route each |
| `common.py` | Input checks, caches, visitor limits (`LIMITS`) and the call to Sarvam 105B |
| `exercises.json` | A copy of the app's exercise list, made by `export.mjs` |
| `check.py` | Calls everything with the real key: `python -m backend.check [photo.jpg]`, about 30 calls |
| `cache/` | Voice clips already made. Git ignores it, and it is safe to delete |

- **After changing `frontend/exercises.js`,** run `node backend/export.mjs`. A test fails if you forget.
- **The model only picks.** Names and cues always come from our own list, and sets or reps outside a safe range are replaced with ours.
- **To change a voice,** edit `SPEAKERS` in `voice.py`.

## Contract between frontend and backend

All four routes exist. Errors are JSON, `{ "error": "..." }`: `400` for wrong input, `429` with `Retry-After` when a limit is used up, `502` when Sarvam fails or its reply can't be used.

### `POST /api/plan`

Request:

```json
{ "level": 1, "days": 4, "goal": "muscle", "muscle": "shoulders", "equipment": ["dumbbells", "band"] }
```

- `level`: `0` new to the gym, `1` under a year, `2` a year or more
- `days`: `2` to `5`
- `goal`: `strength`, `muscle` or `fitness`
- `muscle`: `chest`, `shoulders`, `biceps`, `triceps`, `forearms`, `core`, `back`, `glutes`, `quads`, `hamstrings` or `calves`
- `equipment`: `null` for a full gym, otherwise what the user owns, as keys of `KIT` in `frontend/exercises.js`. `[]` means no equipment

The model only gets exercises the user has the equipment for. `can_do()` in `plan.py` must stay the same rule as `canDo()` in `frontend/plan.js`, and a test checks that.

`done` is optional: the ids the user already did, so the plan can favour new ones: `"done": ["lat-pulldown"]`.

Response, 2 or 3 exercises:

```json
[
  {
    "id": "arnold-press",
    "name": "Arnold press",
    "cue": "Start with palms facing you and rotate them forward as you press.",
    "sets": 3,
    "target": "10 reps"
  }
]
```

`target` is display text, such as `10 reps` or `30 sec`. `sets` is a whole number.

`id` must be one of the ids in `frontend/exercises.js`, or the figure has nothing to show. The model only sees the list for the user's level, and anything else is dropped.

The app calls this once for each muscle in the workout, all at the same time, so a full-body day makes 5 calls. It waits up to 8 seconds, checks the reply with `fromPlans()` in `frontend/plan.js`, and picks the exercises itself if anything is wrong. `target` must be exactly like `10 reps`, or `30 sec` for exercises that have `hold` in `exercises.js`.

### `POST /api/voice`

Request: `{ "text": "Set 1 of 3. Ten reps.", "language": "en-IN" }`

`text` can be up to 700 characters. Response: an MP3, `audio/mpeg`.

`frontend/voice.js` already calls this at every set and rep, and falls back to the phone's voice if it fails. Use the phone's language codes: `hi-IN`, `ta-IN`, `od-IN` and so on.

### `POST /api/scan`

Request: `{ "image": "data:image/jpeg;base64,..." }`, under 2 MB. The app shrinks the photo first, which also removes its location.

Response: `{ "id": "leg-press" }`, an id from `frontend/equipment.json`, or `null` if it sees none of them.

Never store the photos, because other people may be in them.

### `POST /api/ask`

Request: `{ "exercise": "Arnold press", "question": "How do I make this harder?", "level": 1, "equipment": ["dumbbells"], "language": "en-IN" }`

Response: `{ "answer": "..." }`, two or three short sentences, so it can also be read aloud.

`question` can be up to 300 characters. `exercise` is the English name from `exercises.js`. `equipment` is the same as in `/api/plan`, so the coach only suggests moves the user can do. He is also told which moves are harder or easier, by their levels in `exercises.js`. The coach refuses questions that are not about the exercise.

**Pain gets a fixed answer.** The model first decides only one thing: does this message mention pain, an injury or an illness? If so, the answer is always `SEE_A_DOCTOR` from `ask.py`, in our own words. On Dec 29 a test showed why: when the model wrote that answer itself, it gave exercise tips for pain in 6 of the 10 Indian languages. Never merge the two steps again.

### Backend must

- Check every input against the values above before using it.
- Check that the model's reply matches the response shape before returning it.
- Limit requests per visitor, because the live link is public and spends our credits.
- Reuse audio for repeated lines instead of generating it again.

## Sarvam notes

Python SDK: `pip install sarvamai` (tested with 0.1.52). [hello_sarvam.py](hello_sarvam.py) is a working chat example.

- **Chat:** `client.chat.completions_v2(model="sarvam-105b", messages=[...])`. Reasoning is on by default and counts towards `max_tokens` (default 2048). If `content` comes back empty, raise `max_tokens` or pass `reasoning_effort="none"`.
- **Voice:** `client.text_to_speech.convert(text=..., language_code="en-IN", speaker=..., model="bulbul:v4-flash")`. `audios[0]` in the response is base64. The limit is 2,500 characters per request.
- **Languages:** Bulbul speaks English and 10 Indian languages. Speaker names such as `ashwin_en_sports_energetic` are made for one language. They can speak the others, but the accent may be off, so listen before you use one that way.
- **Speed:** Bulbul reads the same line faster or slower each time, even at the lowest `temperature`. "Three more. Don't slow down." took 2.1 to 3.3 seconds. We keep the first take of every line.
- **Docs:** https://docs.sarvam.ai

Check model names and parameters in the docs or the installed SDK. Do not guess them.

## Rules for coding agents

1. **Never commit the API key.** It lives in `.env`, which Git ignores, and only the backend reads it. Nothing in `frontend/` may contain it.
2. **Do not claim a feature works until you have run it.** Keep "Current state" above honest.
3. **Keep the frontend plain HTML, CSS and JavaScript.** No framework, build step or package without agreement from both of us. three.js is the one exception, saved in `frontend/vendor/`.
4. **Do not add features that are not in this file.** Accounts, social feeds, calorie tracking and a mobile app are out of scope.
5. **Keep exercise advice safe.** Beginners get beginner exercises. No medical advice, and no claims about treating injuries.
6. **Pull before you start, and never force-push `main`.**
7. **Before each commit,** run `node --test` in `frontend/` and `python -m unittest test_server` in the project folder, and check `git status` for files that should not be there.
