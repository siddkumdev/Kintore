# Kintore project brief

Read this before changing anything. It is for both of us and for our coding agents.

## What we are building

An AI gym coach for beginners and regulars who want to try new exercises or train new muscle groups. A short quiz learns the user's experience, how often they train and their goal. The user taps a muscle on a body map and gets exercises that suit them.

This is what we told the organisers in Checkpoint 1, so it has to be true by the final submission:

- **Sarvam 105B** builds the plan from the quiz answers.
- **Bulbul** is a voice coach in the user's headphones that talks them through each set.

The point of the app is **learning new exercises**, not logging workouts. When a choice is unclear, pick the option that teaches the user something new.

## Planned features

These are agreed, but not built:

- **Something new each time:** the plan should favour exercises the user has not done yet. Today the same quiz answers and muscle always give the same list.
- **Visual guides:** each exercise shows how to do it, not only a written tip. The format (pictures, animation or video) is not decided.
- **Token Factory:** we want to use one of its open-weight models as well as Sarvam 105B. Its job is not decided. Give it a real one, because judges score depth, not the number of products.

These are still open, so ask before building them:

- The final look of the main screen. The body map with a barbell that fills up is the first version.
- More game features beyond plates and levels.

The quiz asks about training experience and does **not** ask about ethnicity. It does not change which exercises suit someone.

## Hackathon rules that affect the code

- Sarvam Year-End Hackathon, **Hit the Gym** track, team of 2.
- The countdown on the hackathon page ends at **midnight IST at the end of Dec 29, 2026**. Aim to submit that evening.
- Judges decide 90% of the score, the leaderboard 10%. One flow that works every time beats many half-working features.
- Judges look at five things: does it work, Sarvam depth, usefulness, originality and polish.
- The repo stays public. Commit every day from Dec 25 to Dec 29.
- The final submission needs a README with setup steps and a working link or demo video.

## Who owns what

| Part | Folder | Owner |
|---|---|---|
| Frontend | `frontend/` | Frontend teammate |
| Sarvam calls and API | `backend/` (not created yet) | Backend teammate |

Stay in your own folder. If a change needs the other side, agree on it first, then update this file in the same commit.

## Current state

- **Works:** quiz, front and back body map, exercises by level and goal, set-by-set workout, progress saved in the browser.
- **Not connected:** the app makes no Sarvam calls. Exercises come from a fixed list in `frontend/plan.js`.
- **Missing:** the backend, voice, everything under "Planned features" and a live link.

## Contract between frontend and backend

**This is a proposal.** The two routes below do not exist yet. Change them here if you need something different.

### `POST /api/plan`

Request:

```json
{ "level": 1, "days": 4, "goal": "muscle", "muscle": "shoulders" }
```

- `level`: `0` new to the gym, `1` under a year, `2` a year or more
- `days`: `2` to `5`
- `goal`: `strength`, `muscle` or `fitness`
- `muscle`: `chest`, `shoulders`, `biceps`, `triceps`, `forearms`, `core`, `back`, `glutes`, `quads`, `hamstrings` or `calves`

Response, 2 or 3 exercises:

```json
[
  {
    "name": "Arnold press",
    "cue": "Start with palms facing you and rotate them forward as you press.",
    "sets": 3,
    "target": "10 reps"
  }
]
```

`target` is display text, such as `10 reps` or `30 sec`. `sets` is a whole number.

This is the shape `planFor()` in `frontend/plan.js` returns today. The frontend will keep that list as the fallback for when the API fails, so a demo never shows an empty screen.

### `POST /api/voice`

Request: `{ "text": "Set 1 of 3. Ten reps.", "language": "en-IN" }`

Response: the audio file, with the right `Content-Type`.

The frontend will call it from `renderSession()` in `frontend/app.js`, which runs at every set.

### Backend must

- Check every input against the values above before using it.
- Check that the model's reply matches the response shape before returning it.
- Limit requests per visitor, because the live link is public and spends our credits.
- Reuse audio for repeated lines instead of generating it again.

## Sarvam notes

Python SDK: `pip install sarvamai` (tested with 0.1.52). [hello_sarvam.py](hello_sarvam.py) is a working chat example.

- **Chat:** `client.chat.completions_v2(model="sarvam-105b", messages=[...])`. Reasoning is on by default and counts towards `max_tokens` (default 2048). If `content` comes back empty, raise `max_tokens` or pass `reasoning_effort="none"`.
- **Voice:** `client.text_to_speech.convert(text=..., language_code="en-IN", speaker=..., model="bulbul:v4-flash")`. `audios[0]` in the response is base64. The limit is 2,500 characters per request.
- **Languages:** Bulbul speaks English and 10 Indian languages. Speaker names such as `ashwin_en_sports_energetic` are made for one language, so pick a speaker that matches.
- **Docs:** https://docs.sarvam.ai

Check model names and parameters in the docs or the installed SDK. Do not guess them.

## Rules for coding agents

1. **Never commit the API key.** It lives in `.env`, which Git ignores, and only the backend reads it. Nothing in `frontend/` may contain it.
2. **Do not claim a feature works until you have run it.** Keep "Current state" above honest.
3. **Keep the frontend plain HTML, CSS and JavaScript.** No framework, build step or package without agreement from both of us.
4. **Do not add features that are not in this file.** Accounts, social feeds, calorie tracking and a mobile app are out of scope.
5. **Keep exercise advice safe.** Beginners get beginner exercises. No medical advice, and no claims about treating injuries.
6. **Pull before you start, and never force-push `main`.**
7. **Before each commit,** run `node --test` in `frontend/` and check `git status` for files that should not be there.
