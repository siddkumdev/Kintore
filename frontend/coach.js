// The coach is a friendly gym buddy who gets strict for the last reps. Keep lines short: a rep takes under 4 seconds.
// Strict means effort with good form, never pushing through pain.
export const COACH = {
  hello: ["Hey, good to see you. Let's have some fun.", "Hey champ, ready when you are. Let's move.", "Welcome back, my friend. Nice and easy to start."],
  go: ["Go.", "Here we go.", "Let's go."],
  half: ["Halfway. You're doing great.", "Halfway there. Looking strong.", "Half done. Keep that rhythm."],
  lastSet: ["Last set. Give me your best one.", "Last set. No shortcuts now."],
  three: ["Three more. Don't slow down.", "Three left. Stay with me."],
  two: ["Two. No cheating.", "Two more. Keep it clean."],
  one: ["Last one. Make it count.", "One more. Full rep, no half work.", "Final rep. All the way."],
  ten: ["Ten seconds left. Stay strong.", "Ten more seconds. Hold your form."],
  five: ["Five. Stay tight.", "Five more. Don't quit now."],
  there: ["That's the last one. Still going? Take your time.", "That's all of them. Not done yet? Finish at your own pace."],
  praise: ["Yes! That was a good set.", "Nice work. I knew you had it.", "That's how it's done.", "Lovely. You earned this rest."],
  rest: ["Rest now. Breathe slowly.", "Take a break. Have some water.", "Shake it out. You're doing well."],
  ready: ["Ten seconds. Get ready.", "Break's almost over. Get in position."],
  finish: ["Workout done. I'm proud of you.", "That's a wrap. Go eat something good.", "All done. See you tomorrow, champ."],
};

// What to say after a rep, or after a second of a timed exercise. Null means just count.
export function coachMoment(count, { goal, secs }) {
  const left = goal - count;
  if (left <= 0) return { say: secs ? "praise" : "there" }; // reps are only an estimate, so people may still be going
  const push = (secs ? { 10: "ten", 5: "five" } : { 3: "three", 2: "two", 1: "one" })[left];
  if (push) return { say: push, strict: true };
  return goal >= 8 && count === Math.ceil(goal / 2) ? { say: "half" } : null;
}
