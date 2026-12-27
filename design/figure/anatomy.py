"""Kintore figure: every muscle as a path from origin to insertion.

Metres, Y up, facing +Z, character's left is +X. Only the left side is listed; build.py mirrors it.
Path points are (x, y, z, half width, half thickness).
Modelled from scratch after public anatomy plates (OpenStax fig. 11.5, Bougle).
"""
import numpy as np

V = np.array


def skeleton(sex):
    f = sex == "female"
    # Shoulder, hip, knee and foot: how far out each joint is. Her thighs run in towards the knees.
    sh, hp, kn, ft = (0.140, 0.118, 0.096, 0.100) if f else (0.187, 0.095, 0.103, 0.108)
    shoulder = V([sh, 1.435, -0.015])
    down = V([0.643, -0.766, 0.0])
    elbow = shoulder + down * 0.285 + V([0, 0, -0.004])
    wrist = elbow + down * 0.250 + V([0, 0, 0.018])
    knuckle = wrist + down * 0.088
    j = {
        "hips": V([0, 0.970, 0]), "spine": V([0, 1.075, -0.012]), "chest": V([0, 1.235, -0.020]),
        "neck": V([0, 1.490, -0.028]), "head": V([0, 1.590, -0.012]), "headTop": V([0, 1.790, 0]),
        "clavicle": V([0.022, 1.455, 0.012]), "upperArm": shoulder, "upperTwist": shoulder + down * 0.14,
        "foreArm": elbow, "foreTwist": elbow + (wrist - elbow) * 0.5, "hand": wrist, "fingers": knuckle,
        "fingers2": knuckle + down * 0.040, "fingersTip": knuckle + down * 0.082,
        "thumb": wrist + down * 0.022 + V([0.020, 0.016, 0.014]),
        "thumbTip": wrist + down * 0.072 + V([0.036, 0.030, 0.030]),
        "thigh": V([hp, 0.930, 0.0]), "shin": V([kn, 0.500, 0.006]),
        "foot": V([ft, 0.085, -0.025]), "toes": V([ft + 0.013, 0.024, 0.105]),
        "toesTip": V([ft + 0.019, 0.018, 0.175]),
    }
    return j


PARENT = {
    "hips": None, "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck",
    "clavicle": "chest", "upperArm": "clavicle", "upperTwist": "upperArm", "foreArm": "upperArm",
    "foreTwist": "foreArm", "hand": "foreArm", "fingers": "hand", "fingers2": "fingers", "thumb": "hand",
    "thigh": "hips", "shin": "thigh", "foot": "shin", "toes": "foot",
}
TAIL = {
    "hips": "spine", "spine": "chest", "chest": "neck", "neck": "head", "head": "headTop",
    "clavicle": "upperArm", "upperArm": "foreArm", "upperTwist": "foreArm", "foreArm": "hand",
    "foreTwist": "hand", "hand": "fingers", "fingers": "fingers2", "fingers2": "fingersTip",
    "thumb": "thumbTip", "thigh": "shin", "shin": "foot", "foot": "toes", "toes": "toesTip",
}
CENTRE = ["hips", "spine", "chest", "neck", "head"]


def muscles(sex):
    """Returns [(name, group, kind, points, outward, bones)]. kind: muscle, bone or centre (not mirrored)."""
    f = sex == "female"
    J = skeleton(sex)
    S, E, W = J["upperArm"], J["foreArm"], J["hand"]
    d = (E - S) / np.linalg.norm(E - S)
    fd = (W - E) / np.linalg.norm(W - E)
    lat = V([0.766, 0.643, 0.0])
    arm_r, hand_r = (0.72, 0.86) if f else (1.0, 1.0)

    # One set of numbers fits both bodies. These say how hers differs at each height.
    def her(y, heights, values, his=1.0):
        return float(np.interp(y, heights, values)) if f else his

    def tx(y):  # how wide the trunk is: a slim waist between the ribs and wide hips
        return her(y, [0.90, 0.98, 1.04, 1.12, 1.20, 1.30, 1.42, 1.50], [1.16, 1.18, 1.02, 0.77, 0.80, 0.84, 0.82, 0.80])

    def T(*pts):
        return [(x * tx(y), y, z * (0.95 if f else 1), w * (0.9 if f else 1), t * (0.85 if f else 1)) for x, y, z, w, t in pts]

    def C(*pts):  # the core: its width follows the trunk, its depth stays right behind the muscles
        return [(x * tx(y), y, z * (0.95 if f else 1), w * tx(y), t * (0.95 if f else 1)) for x, y, z, w, t in pts]

    hip, knee, foot = J["thigh"][0] - 0.095, J["shin"][0] - 0.103, J["foot"][0] - 0.108

    def L(*pts):  # legs: thickest at the hips, slim from the knees down, around the line of the bones
        out = []
        for x, y, z, w, t in pts:
            r = her(y, [0.10, 0.40, 0.55, 0.70, 0.80, 0.90, 0.99], [0.86, 0.86, 0.84, 0.88, 0.97, 1.08, 1.05])
            move = np.interp(y, [0.085, 0.50, 0.93], [foot, knee, hip])
            near = 1 - her(y, [0.70, 0.85], [1 - r, 0], 0)  # up at the hips the legs stay where they meet
            mx, mz = np.interp(y, [0.085, 0.50, 0.93], [0.108, 0.103, 0.095]), np.interp(y, [0.085, 0.16, 0.26, 0.36, 0.48], [-.026, -.020, -.012, -.004, 0])
            out.append((mx + move + (x + move * min(1, x / 0.095) - mx - move) * near, y, mz + (z - mz) * near, w * r, t * r))
        return out

    def A(*pts):  # upper arm: distance down the arm, sideways, forward
        return [tuple(S + d * s + lat * l * arm_r + V([0, 0, z * arm_r])) + (w * arm_r, t * arm_r) for s, l, z, w, t in pts]

    def F(*pts):  # forearm
        return [tuple(E + fd * s + lat * l * arm_r + V([0, 0, z * arm_r])) + (w * arm_r, t * arm_r) for s, l, z, w, t in pts]

    def H(*pts):  # shoulder region: up to the joint it is as wide as the shoulders, past it every point keeps its place on the arm
        out = []
        for x, y, z, w, t in pts:
            arm = max(S[1] - y, 0) * d[0] / -d[1]  # how far out the arm is at this height
            out.append((x * S[0] / 0.187 if x < 0.187 else S[0] + arm + (x - 0.187 - arm) * arm_r, y, z * (0.9 if f else 1), w * arm_r, t * arm_r))
        return out

    def fan(torso, shoulder):
        return T(*torso) + H(*shoulder)

    TR = ["hips", "spine", "chest"]
    SH = ["chest", "clavicle", "upperArm"]
    UA = ["upperArm", "upperTwist", "foreArm"]
    FA = ["foreArm", "foreTwist", "hand"]
    TH = ["hips", "thigh", "shin"]
    SN = ["thigh", "shin", "foot"]
    FR, BK, SD = (0.25, 0, 1), (0.2, 0, -1), (1, 0, 0)
    m = []

    fill = {"quads": 1.16, "hamstrings": 1.24, "adductors": 1.2, "glutes": 1.16 if f else 1.1, "lats": 1.22, "traps": 1.15, "upper back": 1.25,
            "lower back": 1.2, "biceps": 1.12, "triceps": 1.14, "forearms": 1.2, "obliques": 1.25, "abs": 1.06, "chest": 1.12, "shoulders": 1.1}

    flat = {"obliques": .70, "traps": 1.15} if f else {}

    def add(name, group, pts, out, bones, kind="muscle"):
        pts = [tuple(p[:3]) + (p[3] * fill.get(group, 1), p[4] * flat.get(group, 1)) for p in pts]
        m.append((name, group, kind, pts, out, bones))

    # Chest and shoulders
    add("pec_upper", "chest", fan([(.016, 1.432, .072, .022, .014), (.085, 1.418, .096, .034, .024)], [(.165, 1.392, .078, .030, .026), (.228, 1.345, .024, .012, .012)]), FR, SH)
    add("pec_mid", "chest", fan([(.012, 1.368, .092, .034, .015), (.080, 1.352, .104, .040, .040) if f else (.080, 1.358, .115, .038, .028)], [(.160, 1.356, .086, .030, .028), (.226, 1.336, .022, .012, .012)]), FR, SH)
    low = [(.024, 1.314, .092, .030, .018), (.090, 1.300, .110, .052, .058)] if f else [(.016, 1.300, .098, .030, .013), (.080, 1.294, .116, .036, .027)]
    add("pec_lower", "chest", fan(low, [(.152, 1.318, .088, .030, .026), (.224, 1.327, .020, .012, .012)]), FR, SH)
    add("delt_front", "shoulders", H((.118, 1.470, .030, .016, .011), (.192, 1.450, .056, .030, .024), (.250, 1.393, .046, .027, .022), (.293, 1.330, .010, .010, .010)), (.45, .3, 1), ["clavicle", "upperArm"])
    add("delt_side", "shoulders", H((.186, 1.476, .000, .026, .012), (.238, 1.460, .001, .036, .025), (.282, 1.402, -.002, .034, .024), (.303, 1.328, -.004, .011, .010)), (.766, .643, 0), ["clavicle", "upperArm"])
    add("delt_rear", "shoulders", H((.110, 1.462, -.066, .016, .011), (.192, 1.452, -.070, .030, .023), (.250, 1.394, -.058, .028, .022), (.294, 1.330, -.022, .010, .010)), (.4, .3, -1), ["clavicle", "upperArm"])

    # Arms
    add("biceps_long", "biceps", A((.050, .012, .030, .010, .010), (.145, .014, .044, .021, .025), (.215, .010, .041, .019, .021), (.292, .004, .022, .007, .007)), (0, 0, 1), UA)
    add("biceps_short", "biceps", A((.050, -.016, .028, .010, .010), (.140, -.017, .042, .020, .024), (.210, -.014, .039, .018, .020), (.290, -.004, .022, .007, .007)), (0, 0, 1), UA)
    add("brachialis", "biceps", A((.130, .032, .010, .011, .013), (.210, .031, .016, .015, .018), (.295, .010, .014, .009, .010)), (.766, .643, .4), UA)
    add("triceps_lateral", "triceps", A((.045, .022, -.030, .012, .012), (.125, .027, -.040, .023, .024), (.190, .020, -.038, .018, .018), (.285, .004, -.026, .010, .007)), (.4, .3, -1), UA)
    add("triceps_long", "triceps", A((.015, -.026, -.032, .014, .014), (.115, -.018, -.046, .025, .026), (.190, -.012, -.040, .019, .018), (.285, -.004, -.026, .010, .007)), (-.4, -.3, -1), UA)
    add("triceps_medial", "triceps", A((.150, -.028, -.010, .011, .012), (.220, -.027, -.014, .014, .016), (.285, -.016, -.018, .008, .008)), (-.766, -.643, -.3), UA)
    add("brachioradialis", "forearms", A((.215, .036, .000, .009, .010)) + F((.035, .034, .014, .020, .019), (.105, .029, .012, .018, .015), (.225, .019, .006, .006, .005)), (.6, .5, .6), ["upperTwist", "foreArm", "foreTwist"])
    add("wrist_flexors", "forearms", F((-.010, -.030, .008, .010, .010), (.065, -.014, .028, .024, .021), (.140, -.006, .021, .015, .012), (.245, .000, .012, .008, .005)), (0, 0, 1), FA)
    add("flexor_ulnaris", "forearms", F((-.005, -.034, -.006, .010, .010), (.075, -.033, .000, .017, .020), (.150, -.023, .001, .012, .012), (.245, -.017, .004, .006, .005)), (-.766, -.643, .1), FA)
    add("wrist_extensors", "forearms", F((-.020, .030, -.014, .009, .009), (.065, .018, -.027, .020, .018), (.140, .009, -.022, .014, .011), (.245, .004, -.011, .008, .005)), (.3, .2, -1), FA)
    add("extensor_ulnaris", "forearms", F((.000, .006, -.028, .009, .008), (.075, -.014, -.029, .015, .015), (.150, -.012, -.022, .011, .009), (.245, -.010, -.009, .006, .005)), (-.4, -.3, -1), FA)

    # Front of the trunk
    for i, (a, b, z1, z2) in enumerate([(1.258, 1.222, .100, .103), (1.196, 1.160, .104, .103), (1.133, 1.097, .102, .099)]):
        add(f"abs_{i + 1}", "abs", T((.033, a, z1, .029, .014), (.033, b, z2, .029, .014)), (.12, 0, 1), TR)
    add("abs_4", "abs", T((.031, 1.068, .096, .027, .014), (.027, 1.000, .087, .023, .013), (.013, .925, .066, .009, .009)), (.12, 0, 1), TR)
    for i in range(4):
        y = 1.330 - .037 * i
        add(f"serratus_{i + 1}", "obliques", T((.158, y, -.022, .013, .010), (.157 - .003 * i, y - .012, .024, .015, .013), (.128 - .004 * i, y - .034, .066, .009, .008)), (1, 0, .5), TR)
    for i in range(4):
        y = 1.222 - .040 * i
        add(f"oblique_{i + 1}", "obliques", T((.146 - .003 * i, y + .012, -.022, .022, .012), (.134 - .003 * i, y - .012, .036, .023, .015), (.083, y - .045, .084, .015, .009)), (1, 0, .6), TR)
    add("oblique_low", "obliques", T((.128, 1.085, -.040, .026, .014), (.136, 1.050, .004, .032, .020), (.110, 1.005, .054, .022, .013)), (1, .1, .4), TR)

    # Back
    add("trap_upper", "traps", T((.012, 1.600, -.056, .014, .010), (.044, 1.530, -.048, .034, .024)) + H((.108, 1.484, -.034, .034, .024), (.180, 1.474, -.014, .014, .010)), (.2, .6, -.7), ["head", "neck", "chest", "clavicle"])
    add("trap_mid", "traps", T((.010, 1.440, -.098, .042, .011), (.066, 1.448, -.104, .036, .016)) + H((.150, 1.460, -.074, .016, .010)), BK, ["chest", "clavicle"])
    add("trap_lower", "traps", T((.010, 1.215, -.098, .010, .007), (.026, 1.310, -.110, .026, .013), (.070, 1.390, -.114, .026, .014)) + H((.120, 1.440, -.094, .012, .008)), BK, ["chest", "clavicle", "spine"])
    add("infraspinatus", "upper back", T((.074, 1.350, -.112, .020, .015)) + H((.130, 1.370, -.106, .028, .021), (.192, 1.405, -.066, .012, .011)), BK, SH)
    add("teres", "upper back", T((.104, 1.288, -.100, .017, .016)) + H((.158, 1.318, -.086, .021, .022), (.220, 1.348, -.030, .011, .011)), (.4, -.2, -1), SH)
    add("lat_upper", "lats", T((.026, 1.236, -.098, .030, .011), (.100, 1.256, -.098, .036, .021)) + H((.170, 1.292, -.056, .032, .024), (.218, 1.338, -.012, .010, .010)), (.6, 0, -1), ["spine", "chest", "upperArm"])
    add("lat_mid", "lats", T((.028, 1.160, -.090, .034, .010), (.100, 1.186, -.086, .038, .019)) + H((.164, 1.256, -.044, .034, .024), (.216, 1.332, -.010, .010, .010)), (.7, 0, -.9), ["hips", "spine", "chest", "upperArm"])
    add("lat_lower", "lats", T((.046, 1.070, -.080, .028, .009), (.104, 1.118, -.068, .034, .016)) + H((.154, 1.215, -.032, .030, .021), (.214, 1.326, -.008, .010, .010)), (.8, 0, -.7), ["hips", "spine", "chest", "upperArm"])
    add("erector", "lower back", T((.024, .985, -.082, .018, .014), (.034, 1.070, -.083, .025, .023), (.034, 1.170, -.090, .022, .017), (.030, 1.300, -.096, .016, .010)), (.1, 0, -1), TR)
    add("neck_front", "neck", T((.018, 1.460, .040, .011, .010), (.038, 1.535, .024, .016, .014), (.052, 1.615, -.016, .014, .010)), (.6, 0, 1), ["chest", "neck", "head"])
    add("neck_back", "neck", T((.026, 1.490, -.052, .022, .018), (.026, 1.555, -.050, .024, .018), (.030, 1.630, -.050, .024, .014)), (.5, 0, -1), ["chest", "neck", "head"])

    # Hips and thighs
    add("glute_max", "glutes", L((.030, .990, -.078, .034, .020), (.082, .935, -.098, .056, .048), (.132, .865, -.066, .042, .034), (.150, .795, -.020, .014, .012)), (.35, 0, -1), ["hips", "thigh"])
    add("glute_med", "glutes", L((.086, 1.040, -.046, .038, .018), (.134, .985, -.022, .044, .026), (.156, .915, -.006, .020, .016)), (1, .2, -.5), ["hips", "thigh"])
    add("tfl", "glutes", L((.122, 1.035, .034, .015, .014), (.146, .965, .030, .021, .020), (.158, .870, .012, .012, .011), (.156, .700, .000, .009, .006), (.146, .520, .002, .007, .005)), (1, 0, .5), TH)
    add("rectus_femoris", "quads", L((.112, .985, .048, .010, .010), (.120, .860, .076, .026, .025), (.118, .725, .078, .030, .027), (.110, .600, .062, .016, .013), (.106, .530, .054, .011, .007)), (0, 0, 1), TH)
    add("vastus_lateralis", "quads", L((.152, .870, .012, .016, .016), (.166, .760, .030, .036, .034), (.158, .650, .040, .033, .030), (.134, .553, .042, .013, .011)), (1, 0, .7), TH)
    add("vastus_medialis", "quads", L((.078, .770, .048, .013, .014), (.070, .665, .052, .025, .026), (.066, .585, .046, .027, .028), (.084, .528, .046, .010, .010)), (-.7, 0, 1), TH)
    add("sartorius", "quads", L((.128, 1.020, .056, .010, .009), (.098, .880, .076, .013, .011), (.054, .730, .052, .013, .011), (.046, .590, .010, .012, .010), (.076, .468, .024, .007, .005)), (-.6, 0, .8), TH)
    add("adductor_long", "adductors", L((.018, .930, .036, .012, .012), (.048, .860, .048, .026, .022), (.068, .770, .036, .016, .016)), (-.3, 0, 1), TH)
    add("adductor_magnus", "adductors", L((.026, .900, -.012, .022, .030), (.042, .800, -.004, .030, .040), (.058, .680, -.002, .020, .024), (.064, .560, -.004, .010, .010)), (-1, 0, 0), TH)
    add("gracilis", "adductors", L((.012, .912, .010, .010, .010), (.022, .770, .006, .015, .014), (.044, .600, -.014, .011, .011), (.070, .470, .012, .006, .005)), (-1, 0, .1), TH)
    add("biceps_femoris", "hamstrings", L((.094, .880, -.062, .014, .014), (.132, .745, -.064, .026, .030), (.140, .625, -.054, .020, .023), (.148, .495, -.022, .007, .007)), (.4, 0, -1), TH)
    add("semitendinosus", "hamstrings", L((.080, .880, -.066, .014, .014), (.086, .745, -.076, .023, .028), (.080, .625, -.060, .017, .019), (.070, .490, -.026, .006, .006)), (-.1, 0, -1), TH)
    add("semimembranosus", "hamstrings", L((.058, .810, -.050, .016, .018), (.054, .690, -.052, .022, .026), (.060, .570, -.044, .017, .018), (.072, .490, -.026, .008, .008)), (-.7, 0, -1), TH)

    # Lower legs
    add("gastroc_medial", "calves", L((.086, .505, -.040, .011, .011), (.074, .405, -.058, .034, .036), (.080, .315, -.054, .028, .026), (.100, .220, -.050, .010, .008), (.108, .105, -.050, .011, .010)), (-.3, 0, -1), SN)
    add("gastroc_lateral", "calves", L((.128, .505, -.038, .011, .011), (.138, .415, -.054, .032, .033), (.132, .330, -.050, .025, .023), (.112, .220, -.050, .009, .008), (.108, .105, -.050, .011, .010)), (.3, 0, -1), SN)
    add("soleus_lateral", "calves", L((.150, .420, -.022, .014, .014), (.146, .290, -.026, .024, .024), (.126, .160, -.036, .016, .014)), (1, 0, -.4), SN)
    add("soleus_medial", "calves", L((.070, .390, -.014, .016, .014), (.076, .280, -.026, .026, .022), (.092, .160, -.036, .018, .013)), (-1, 0, -.4), SN)
    add("tibialis", "shins", L((.128, .462, .020, .010, .010), (.130, .375, .026, .025, .022), (.124, .250, .012, .019, .017), (.104, .110, .014, .008, .006)), (.4, 0, 1), SN)
    add("peroneus", "shins", L((.156, .452, -.004, .009, .009), (.156, .355, .000, .019, .017), (.142, .210, -.014, .014, .012), (.138, .090, -.030, .007, .006)), (1, 0, .2), SN)

    # Everything that is not a muscle
    b = lambda name, pts, out, bones: add(name, "body", pts, out, bones, "bone")
    b("core_shoulder", T((.060, 1.420, -.020, .050, .050)) + H((.130, 1.425, -.018, .046, .044), (.187, 1.430, -.015, .036, .036)), (0, 0, 1), ["chest", "clavicle", "upperArm"])
    b("core_arm", A((.000, .000, .000, .034, .034), (.150, .002, -.002, .028, .030), (.285, .000, -.002, .031, .026)), (0, 0, 1), UA)
    b("core_forearm", F((.000, .000, .000, .030, .025), (.110, .000, .000, .022, .018), (.252, .000, .002, .024, .016)), (0, 0, 1), FA)
    K = J["fingers"]
    hx = V([0.766, 0.643, 0]) * hand_r
    pt = lambda p, w, t: tuple(p) + (w * hand_r, t * hand_r)
    b("palm", [pt(W, .023, .016), pt(W + fd * .045 + V([0, 0, .001]), .036, .016), pt(W + fd * .088, .038, .012)], (0, 0, 1), ["foreTwist", "hand", "fingers"])
    for i, (off, ln) in enumerate([(.0285, .072), (.0098, .080), (-.0090, .075), (-.0275, .061)]):
        b(f"finger_{i}", [pt(K + hx * off, .0088, .0095), pt(K + hx * off * 1.03 + d * ln * .5, .0080, .0085), pt(K + hx * off * 1.03 + d * ln, .0066, .0068)], (0, 0, 1), ["hand", "fingers", "fingers2"])
    b("thumb", [pt(W + fd * .018 + hx * .018 + V([0, 0, .010]), .014, .014), pt(J["thumb"] * .5 + J["thumbTip"] * .5, .0110, .0110), pt(J["thumbTip"], .0080, .0080)], (0, 0, 1), ["hand", "thumb"])
    b("core_thigh", L((.095, .930, .000, .052, .052), (.100, .740, .004, .050, .046), (.103, .560, .002, .044, .040), (.103, .490, -.002, .040, .038)), (0, 0, 1), TH)
    b("patella", L((.104, .515, .040, .025, .018), (.104, .480, .036, .023, .018)), (0, 0, 1), ["thigh", "shin"])
    b("core_shin", L((.103, .480, .000, .043, .036), (.103, .360, -.004, .036, .034), (.104, .260, -.012, .028, .030), (.107, .160, -.020, .021, .024), (.108, .085, -.026, .030, .028)), (0, 0, 1), SN)
    b("foot", L((.107, .040, -.058, .027, .036), (.108, .056, -.012, .030, .042), (.116, .040, .050, .038, .030), (.121, .026, .105, .043, .021), (.124, .021, .134, .040, .015)), (0, 1, .15), ["shin", "foot", "toes"])
    for i, (x, z, r) in enumerate([(.098, .176, .0125), (.117, .174, .0088), (.132, .168, .0082), (.146, .160, .0078), (.158, .150, .0076)]):
        b(f"toe_{i}", L((x, .021, .118, r, r), (x, .019, (z + .118) / 2, r, r), (x, r + .003, z - r, r * 1.05, r)), (0, 1, 0), ["foot", "toes"])
    c = lambda name, pts, out, bones: add(name, "body", pts, out, bones, "centre")
    c("ribcage", C((0, 1.440, -.018, .100, .060), (0, 1.380, -.006, .140, .088), (0, 1.280, .002, .146, .097), (0, 1.200, .004, .132, .092)), (0, 0, 1), TR)
    c("belly", C((0, 1.220, .004, .128, .090), (0, 1.110, .006, .118, .084), (0, 1.030, .002, .124, .080)), (0, 0, 1), TR)
    c("pelvis", C((0, 1.040, -.004, .118, .076), (0, .985, -.006, .128, .080), (0, .935, -.004, .086, .066), (0, .895, -.004, .036, .044)), (0, 0, 1), ["hips", "thigh"])
    n = .80 if f else 1
    c("neck", [(0, 1.440, -.022, .054 * n, .050 * n), (0, 1.530, -.018, .049 * n, .050 * n), (0, 1.630, -.006, .050 * n, .054 * n)], (0, 0, 1), ["chest", "neck", "head"])
    h = .92 if f else 1
    c("skull", [(0, 1.640, -.016, .060 * h, .074 * h), (0, 1.690, -.012, .075 * h, .094 * h), (0, 1.730, -.012, .072 * h, .090 * h)], (0, 0, 1), ["head"])
    c("jaw", [(0, 1.690, .024, .064 * h, .062 * h), (0, 1.640, .028, .057 * h, .058 * h), (0, 1.604, .036, .044 * h, .042 * h)], (0, 0, 1), ["head"])
    if f:  # Hair combed back into a bun. The bun is a ring, so its strands wind around it.
        up, back = V([0, .88, -.475]), V([0, -.475, -.88])
        add("hair", "hair", [(0, 1.678, .002, .070, .071), (0, 1.718, -.014, .080, .089), (0, 1.748, -.030, .071, .081)], (0, 0, 1), ["head"], "centre")
        ring = [V([0, 1.821, -.069]) + .020 * (np.cos(a) * back + np.sin(a) * V([1, 0, 0])) for a in np.linspace(0, 2 * np.pi, 13)]
        add("bun", "hair", [tuple(q) + (.022, .022) for q in ring], up, ["head"], "centre")
    return m
