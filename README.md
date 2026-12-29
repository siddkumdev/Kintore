# Kintore

An AI gym coach for beginners and regulars who want to try new exercises or train new muscle groups. Built for the Sarvam Year-End Hackathon, Hit the Gym track.

<img src="docs/main-screen.png" alt="Four screens: an ink drawing of a body holds up the words Chest Day on the home screen, squats with the word Quads in dark mode, does a bench press while the coach's voice makes orange waves, and holds up Leg Day at the end of a workout, next to a progress bar for each muscle" width="900">

**Try it:** https://kintore-pied.vercel.app/

**Watch it:** [the demo video](https://siddkumdev.github.io/Kintore/docs/demo.mp4), a minute and a half, narrated by the coach himself.

Made for phones. Put your headphones on and start a workout with **With voice coach** to hear him. You can also run it yourself:

## Run it

You need Python 3.10 or newer and a [Sarvam](https://docs.sarvam.ai) API key.

1. Put `SARVAM_API_KEY=...` in a file called `.env` in this folder.
2. Run:

```
pip install -r requirements.txt
python server.py
```

3. Open http://127.0.0.1:5173.

To check that every Sarvam feature works with your key, run `python -m backend.check`. It makes about 30 calls and saves voice clips in `backend/cache/check/` for you to listen to.

To run the tests, use Node 22 or newer:

```
python -m unittest test_server
cd frontend
node --test
```

## Put it online

**On Vercel:** [import the repository](https://vercel.com/new), pick the **Other** preset, add `SARVAM_API_KEY` under Environment Variables and press Deploy. `vercel.json` has all other settings, such as running the server in Mumbai, close to Sarvam.

**On any other host that runs Python:** install with `pip install -r requirements.txt`, start with `python server.py`, and set these environment variables:

| Variable | Value |
|---|---|
| `SARVAM_API_KEY` | Your key |
| `HOST` | `0.0.0.0` |
| `PORT` | Most hosts set this themselves |
| `TRUST_PROXY` | `1` if the host puts a proxy in front of the app, as most do. Without it, all visitors share one limit |

Every visitor has a limit per minute and per day, and so does everyone together, so a public link can't use up your credits quickly. Change them in `LIMITS` in `backend/common.py`.

## What works

- A 3D male or female muscle figure, drawn in ink like an old anatomy book. He carries today's workout as a heavy word, and the longer your streak, the easier he carries it.
- Touch a muscle and he lifts its name with exactly that muscle. Tap it to see its exercises.
- 112 exercises, each acted out by the figure. Working muscles turn green while stretched and orange while squeezed.
- Onboarding in your own language: five quick questions, and the 3D body acts out each answer.
- Scan a gym machine: Gemma 4 on Sarvam recognises it, and your photo breaks into dots of ink that rebuild it in 3D, with the figure showing you how to use it.
- Workouts that fit your equipment: a full gym, whatever you own at home, or nothing at all. Every muscle has moves in every setup.
- Ready-made routines that put new exercises first, and your own saved workouts.
- A set-by-set workout with a rep counter, with a voice coach or visual only.
- A voice coach who is a friendly gym buddy, and gets strict for the last three reps. The water on every page moves with his voice.
- A rest timer, and a see-through ghost of your last workout that you try to beat by one rep.
- One new move to learn every day, a streak and levels.
- Your body is a drawing. Every rep inks in the muscles it worked, until each one is finished.
- Every finished workout becomes a numbered page of your own anatomy book, and a picture you can share.
- English and 10 Indian languages. Sarvam 105B translated the text.

## How it uses Sarvam

| Product | What it does in Kintore |
|---|---|
| Sarvam 105B | Picks the exercises for a ready-made workout from your quiz answers and your equipment, new ones first. Answers questions about the exercise you are doing, in your language, with tips that fit your equipment. Translated the app into 10 Indian languages. |
| Bulbul v4 | The voice coach in your headphones, in 11 languages. If it can't answer, your phone's own voice takes over. |
| Gemma 4 on Token Factory | Names the gym machine in your photo. |

The app checks everything the models send back. Exercises come from our own list, sets and reps have to be in a safe range, and a message about pain always gets the same answer: stop, and ask a doctor or a physiotherapist.

We had every translated line turned back into English and compared it with the original. That caught about 220 wrong or unclear lines, which are fixed now. Still open: nobody who speaks the 10 Indian languages has read them or listened to those voices yet.

## Working on it

Read [PROJECT.md](PROJECT.md) first. It has the API contract, how the 3D figure works, who owns what and the rules for coding agents. Keep the API key on the backend and never put it in `frontend/`.

## Credits

We made the 3D figures ourselves with a Blender script in `design/figure/`. The 3D drawing uses [three.js](https://threejs.org) (MIT, see `frontend/vendor/three.LICENSE`). The lettering uses Barlow Condensed, Instrument Sans and Anek from Google Fonts (Open Font License). The gym photo in the demo video is [Gym Leg Press Machine](https://commons.wikimedia.org/wiki/File:Gym_Leg_Press_Machine.jpg) by Aliva Sahoo ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)).
