# Kintore

An AI gym coach for beginners and regulars who want to try new exercises or train new muscle groups. Built for the Sarvam Year-End Hackathon, Hit the Gym track.

<img src="docs/main-screen.png" alt="Main screen: a 3D body with trained muscles glowing green, workout buttons and today's new move" width="300">

## Run it

You need Python 3.10 or newer and a [Sarvam](https://docs.sarvam.ai) API key.

1. Put `SARVAM_API_KEY=...` in a file called `.env` in this folder.
2. Run:

```
pip install sarvamai
python server.py
```

3. Open http://127.0.0.1:5173.

To run the tests, use Node 22 or newer:

```
python -m unittest test_server
cd frontend
node --test
```

## What works

- A 3D male or female muscle figure. Drag over it to light up muscles, tap one to see its exercises.
- 88 exercises, each acted out by the figure. Working muscles glow green while stretched and orange while squeezed.
- Onboarding in your own language: four quick questions, and the 3D body acts out each answer.
- Scan a gym machine: Gemma 4 on Sarvam recognises it, and your photo breaks into particles that rebuild it in 3D, with the figure showing you how to use it.
- Ready-made routines that put new exercises first, and your own saved workouts.
- A set-by-set workout with a rep counter, with a voice coach or visual only.
- A voice coach who is a friendly gym buddy, and gets strict for the last three reps.
- A rest timer, and a see-through ghost of your last workout that you try to beat by one rep.
- One new move to learn every day, a streak, levels, a rank for every muscle, and trained muscles that glow for a week.
- English and 10 Indian languages. Sarvam 105B translated the text.

## What doesn't work yet

Bulbul's voice and "Ask the coach" need the backend, which isn't built yet. Until then the voice coach uses your phone's own voice, and "Ask the coach" says it can't answer.

## Working on it

Read [PROJECT.md](PROJECT.md) first. It has the API contract, how the 3D figure works, who owns what and the rules for coding agents. Keep the API key on the backend and never put it in `frontend/`.

## Credits

We made the 3D figures ourselves with a Blender script in `design/figure/`. The 3D drawing uses [three.js](https://threejs.org) (MIT, see `frontend/vendor/three.LICENSE`).
