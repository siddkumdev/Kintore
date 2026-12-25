// level: 0 = new to the gym, 1 = under a year, 2 = a year or more
const ex = (name, level, cue, hold = false) => ({ name, level, cue, hold });

export const EXERCISES = {
  chest: [
    ex("Incline push-up", 0, "Hands on a bench, body in one straight line. Lower your chest to the edge."),
    ex("Machine chest press", 0, "Handles level with mid-chest. Press without locking your elbows."),
    ex("Dumbbell bench press", 1, "Lower until your elbows are just below the bench, then press up."),
    ex("Paused bench press", 2, "Hold the bar still on your chest for two seconds, then drive up."),
  ],
  shoulders: [
    ex("Seated dumbbell press", 0, "Back against the pad. Press from ear height to overhead."),
    ex("Lateral raise", 0, "Soft elbows. Lift out to the sides and stop at shoulder height."),
    ex("Arnold press", 1, "Start with palms facing you and rotate them forward as you press."),
    ex("Standing barbell press", 2, "Squeeze your glutes, press straight up and move your head through."),
  ],
  biceps: [
    ex("Dumbbell curl", 0, "Pin your elbows to your sides. Lower slower than you lift."),
    ex("Hammer curl", 0, "Thumbs up the whole way, no swinging."),
    ex("Incline dumbbell curl", 1, "Lie back on an incline bench and let your arms hang behind you."),
    ex("Chin-up", 2, "Palms facing you. Pull until your chin clears the bar."),
  ],
  triceps: [
    ex("Cable pushdown", 0, "Elbows stay at your ribs. Push until your arms are straight."),
    ex("Overhead dumbbell extension", 0, "One dumbbell, both hands. Lower it behind your head."),
    ex("Close-grip bench press", 1, "Hands shoulder-width apart, elbows tucked in."),
    ex("Parallel bar dip", 2, "Stay upright. Lower until your upper arms are level with the floor."),
  ],
  forearms: [
    ex("Farmer's carry", 0, "Heavy dumbbells, tall posture, slow steps.", true),
    ex("Wrist curl", 0, "Rest your forearms on a bench and curl only your wrists."),
    ex("Reverse curl", 1, "Palms down on the bar, elbows still."),
    ex("Towel hang", 2, "Loop a towel over the bar and hang from both ends.", true),
  ],
  core: [
    ex("Plank", 0, "Elbows under shoulders. Squeeze your glutes and keep breathing.", true),
    ex("Dead bug", 0, "Press your lower back into the floor. Move opposite arm and leg."),
    ex("Cable crunch", 1, "Kneel and curl your ribs towards your hips. Your hips stay still."),
    ex("Hanging leg raise", 2, "Lift your legs without swinging, then lower slowly."),
  ],
  back: [
    ex("Lat pulldown", 0, "Pull the bar to your upper chest and lead with your elbows."),
    ex("Seated cable row", 0, "Sit tall. Pull to your belly button and squeeze."),
    ex("One-arm dumbbell row", 1, "Hand and knee on a bench. Pull the weight to your hip, each side."),
    ex("Pull-up", 2, "Start from a full hang and pull until your chin clears the bar."),
  ],
  glutes: [
    ex("Glute bridge", 0, "Drive through your heels and pause at the top."),
    ex("Step-up", 0, "Whole foot on the box. Stand up without pushing off the back leg."),
    ex("Barbell hip thrust", 1, "Shoulders on a bench, chin tucked. Finish with your hips level."),
    ex("Deficit reverse lunge", 2, "Stand on a low plate and step back deep, each side."),
  ],
  quads: [
    ex("Goblet squat", 0, "Hold a dumbbell at your chest and sit down between your knees."),
    ex("Leg press", 0, "Lower until your knees reach 90 degrees. Lower back stays on the pad."),
    ex("Bulgarian split squat", 1, "Back foot on a bench. Drop straight down, each side."),
    ex("Front squat", 2, "Bar on your shoulders, elbows high, chest up."),
  ],
  hamstrings: [
    ex("Lying leg curl", 0, "Hips stay on the pad. Lower for a count of three."),
    ex("Dumbbell Romanian deadlift", 0, "Push your hips back with soft knees until you feel a stretch."),
    ex("Swiss ball leg curl", 1, "Hips up, then roll the ball towards you with your heels."),
    ex("Nordic curl", 2, "Anchor your ankles and lower your body as slowly as you can."),
  ],
  calves: [
    ex("Standing calf raise", 0, "Full stretch at the bottom and a pause at the top."),
    ex("Seated calf raise", 0, "Weight on your knees. Lift your heels high."),
    ex("Single-leg calf raise", 1, "Hold a wall for balance and use the full range, each side."),
    ex("Skipping rope", 2, "Stay on the balls of your feet with small, quick hops.", true),
  ],
};

const SCHEME = {
  strength: { sets: 4, reps: 6 },
  muscle: { sets: 3, reps: 10 },
  fitness: { sets: 2, reps: 15 },
};

export const DEFAULT_PROFILE = { level: 0, days: 3, goal: "fitness" };

// The backend's Sarvam plan replaces this. Keep the return shape and the screens don't change.
export function planFor({ level, goal }, muscle) {
  const { sets, reps } = SCHEME[goal];
  return EXERCISES[muscle]
    .filter((e) => e.level <= level)
    .sort((a, b) => b.level - a.level)
    .slice(0, 3)
    .map(({ name, cue, hold }) => ({ name, cue, sets, target: hold ? "30 sec" : `${reps} reps` }));
}

export const PLATES_PER_BAR = 8;

export const progress = (plates) => ({
  level: Math.floor(plates / PLATES_PER_BAR) + 1,
  loaded: plates % PLATES_PER_BAR,
});

// Local YYYY-MM-DD, so a late-night workout counts for the day it felt like
export const dayKey = (date) => date.toLocaleDateString("en-CA");

export function daysThisWeek(days, today = new Date()) {
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return days.filter((d) => d >= dayKey(monday) && d <= dayKey(today)).length;
}
