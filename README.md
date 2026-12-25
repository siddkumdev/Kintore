# Kintore

An AI gym coach for beginners and regulars who want to try new exercises or train new muscle groups. Built for the Sarvam Year-End Hackathon, Hit the Gym track.

<img src="docs/main-screen.png" alt="Main screen: a 3D body with trained muscles glowing green, workout buttons and today's new move" width="300">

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

- A 3D male or female muscle figure. Drag over it to light up muscles, tap one to see its exercises.
- 88 exercises, each acted out by the figure. Working muscles glow green while stretched and orange while squeezed.
- Ready-made routines that put new exercises first, and your own saved workouts.
- A set-by-set workout with a rep counter, with a voice coach or visual only.
- One new move to learn every day, a streak, levels, and trained muscles that glow for a week.
- English and 10 Indian languages. Sarvam 105B translated the text.

## What doesn't work yet

The app makes no live Sarvam calls, because the backend doesn't exist yet. Until then the voice coach uses your phone's own voice, and "Ask the coach" says it can't answer.

## Working on it

Read [PROJECT.md](PROJECT.md) first. It has the API contract, how the 3D figure works, who owns what and the rules for coding agents. Keep the API key on the backend and never put it in `frontend/`.

## Credits

We made the 3D figures ourselves with a Blender script in `design/figure/`. The 3D drawing uses [three.js](https://threejs.org) (MIT, see `frontend/vendor/three.LICENSE`).
