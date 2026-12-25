# Kintore

An AI gym coach for beginners and regulars who want to try new exercises or train new muscle groups. Built for the Sarvam Year-End Hackathon, Hit the Gym track.

<img src="docs/main-screen.png" alt="Main screen: a body map with the shoulders selected and shoulder exercises below" width="300">

## Run the frontend

It is plain HTML, CSS and JavaScript, so there is nothing to install or build.

```
python -m http.server 5173 --bind 127.0.0.1 --directory frontend
```

Open http://127.0.0.1:5173. To run the tests, use Node 22 or newer:

```
cd frontend
node --test
```

## Test the Sarvam key

Put `SARVAM_API_KEY=...` in a `.env` file in this folder, then:

```
pip install sarvamai
python hello_sarvam.py
```

## What works

- A three-question quiz: experience, days per week and goal
- A front and back body map with 11 tappable muscle groups
- Exercises picked by level and goal
- A set-by-set workout that loads a plate for each finished exercise; eight plates is a new level

## Connecting the backend

Read [PROJECT.md](PROJECT.md) first. It has the API contract, who owns what and the rules for coding agents.

The frontend does not call Sarvam yet. Exercises come from a fixed list in `frontend/plan.js`.

- **Plan:** `planFor(profile, muscle)` is the one function to replace. It takes `{ level: 0-2, days: 2-5, goal: "strength" | "muscle" | "fitness" }` and a muscle name, and returns `[{ name, cue, sets, target }]`.
- **Voice coach:** `renderSession()` in `frontend/app.js` runs at every set, so that is where Bulbul audio should play.
- **API key:** keep it on the backend. Never put it in `frontend/`.
