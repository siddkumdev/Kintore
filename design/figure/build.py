"""Builds the Kintore figure: a rigged mesh and its muscle data, in the app's own format.

blender --background --python build.py -- male out_dir [preview.png]
"""
import json
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anatomy import CENTRE, PARENT, TAIL, muscles, skeleton

args = sys.argv[sys.argv.index("--") + 1:]
SEX, OUT = args[0], args[1]
PREVIEW = args[2] if len(args) > 2 else None
CELL = 0.0030
# The app's format has room for 65,535 vertices, which is about 105,000 faces
FACES = 100000
GROOVE = 0.0030
# Muscles that are one sheet get shallower grooves between their own parts
SHEET = {"chest": .35 if SEX == "male" else .1, "lats": .45, "shoulders": .6}
BLEND = 0.018
FLIP = np.array([-1.0, 1.0, 1.0])
# Muscles between the trunk and the arm: how much the trunk end follows the shoulder blade, where along the muscle
# it leaves the trunk, and how sharply it then heads for the arm
SHOULDER = {
    "pec_upper": (.35, .25, 1.6), "pec_mid": (.15, .25, 1.6), "pec_lower": (.05, .25, 1.6),
    "lat_upper": (.20, .30, 1.6), "lat_mid": (.05, .35, 1.6), "lat_lower": (0, .35, 1.6),
    "teres": (.75, .10, 1.4), "infraspinatus": (.85, .10, 1.4),
}
# The shoulder muscle wraps the joint, so it swings from the shoulder blade over to the arm instead: from where to where along it
WRAP = (-.2, .6)
SHOULDER |= {name: (1, *WRAP) for name in ("delt_front", "delt_side", "delt_rear")}
# Guides sit at these points along each of them. rig.js strings the guides between the muscle's two attachments.
GUIDES = (.3, .5, .72, .95)
WRAP_GUIDES = (.3, .5)

class Part:
    def __init__(self, name, group, kind, pts, out, bones):
        p = np.array(pts, float)
        # Smooth the path and its thickness
        n, dense = len(p), []
        for i in range(n - 1):
            a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, n - 1)]
            for t in np.linspace(0, 1, 9)[: 9 if i == n - 2 else 8]:
                dense.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        q = np.array(dense)
        q[:, 3:] = np.maximum(q[:, 3:], .0035)
        self.name, self.group, self.kind, self.bones = name, group, kind, bones
        self.p, self.r = q[:, :3], q[:, 3:]
        tan = np.gradient(self.p, axis=0)
        tan /= np.linalg.norm(tan, axis=1, keepdims=True)
        o = np.array(out, float)
        nrm = o - tan * (tan @ o)[:, None]
        nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
        self.tan, self.nrm, self.wid = tan, nrm, np.cross(tan, nrm)
        seg = np.linalg.norm(np.diff(self.p, axis=0), axis=1)
        self.s = np.concatenate([[0], np.cumsum(seg)])
        self.round = self.r.max(axis=0).mean()
        if group == "hair":
            self.round = .158 / np.pi  # the app's format has room for .16, and this puts a dark gap between two strands at the back

    def eval(self, x, full=False):
        """Signed distance (approximate) from points x to the muscle, and its fibre coordinates."""
        best = np.full(len(x), np.inf)
        idx, frac = np.zeros(len(x), int), np.zeros(len(x))
        for i in range(len(self.p) - 1):
            a, ab = self.p[i], self.p[i + 1] - self.p[i]
            t = np.clip((x - a) @ ab / (ab @ ab), 0, 1)
            dd = ((x - a - t[:, None] * ab) ** 2).sum(1)
            m = dd < best
            best[m], idx[m], frac[m] = dd[m], i, t[m]
        mix = lambda arr: arr[idx] * (1 - frac)[:, None] + arr[idx + 1] * frac[:, None]
        o, r = x - mix(self.p), mix(self.r)
        w, n = (o * mix(self.wid)).sum(1), (o * mix(self.nrm)).sum(1)
        l = np.sqrt(np.maximum((o * o).sum(1) - w * w - n * n, 0))
        rl = r.min(1)
        k0 = np.sqrt((w / r[:, 0]) ** 2 + (n / r[:, 1]) ** 2 + (l / rl) ** 2) + 1e-9
        k1 = np.sqrt((w / r[:, 0] ** 2) ** 2 + (n / r[:, 1] ** 2) ** 2 + (l / rl ** 2) ** 2) + 1e-9
        f = k0 * (k0 - 1) / k1
        if not full:
            return f
        along = (self.s[idx] * (1 - frac) + self.s[idx + 1] * frac) / self.s[-1]
        around = np.arctan2(w / r[:, 0], n / r[:, 1]) * self.round
        if self.group == "hair":
            around = np.abs(around)  # the same on both sides, or a seam would run down the back of the head
        return f, around, along


def smooth_axis(a, axis):
    b = a.copy()
    s = [slice(None)] * 3
    mid, lo, hi = list(s), list(s), list(s)
    mid[axis], lo[axis], hi[axis] = slice(1, -1), slice(0, -2), slice(2, None)
    b[tuple(mid)] = .5 * a[tuple(mid)] + .25 * (a[tuple(lo)] + a[tuple(hi)])
    return b


def surface_nets(F, origin):
    """Vectorised surface nets: one vertex per cell the surface crosses."""
    nx, ny, nz = F.shape
    inside = F < 0
    c = np.zeros((nx - 1, ny - 1, nz - 1), np.int8)
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    sl = lambda i, j, k: (slice(i, nx - 1 + i), slice(j, ny - 1 + j), slice(k, nz - 1 + k))
    for q in corners:
        c += inside[sl(*q)]
    cells = np.argwhere((c > 0) & (c < 8))
    index = np.full(c.shape, -1, np.int64)
    index[tuple(cells.T)] = np.arange(len(cells))
    vals = {q: F[tuple((cells + q).T)] for q in corners}
    acc, cnt = np.zeros((len(cells), 3)), np.zeros(len(cells))
    for a in corners:
        for ax in range(3):
            if a[ax]:
                continue
            b = tuple(1 if i == ax else v for i, v in enumerate(a))
            va, vb = vals[a], vals[b]
            m = (va < 0) != (vb < 0)
            t = np.zeros(len(cells))
            t[m] = va[m] / (va[m] - vb[m])
            pos = np.tile(np.array(a, float), (len(cells), 1))
            pos[:, ax] = t
            acc[m] += pos[m]
            cnt[m] += 1
    verts = origin + (cells + acc / cnt[:, None]) * CELL
    quads = []
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3
        a = [slice(None)] * 3
        b = [slice(None)] * 3
        a[ax], b[ax] = slice(0, -1), slice(1, None)
        A, B = inside[tuple(a)], inside[tuple(b)]
        e = np.argwhere(A != B)
        e = e[(e[:, u] > 0) & (e[:, v] > 0) & (e[:, u] < F.shape[u] - 1) & (e[:, v] < F.shape[v] - 1)]
        def at(du, dv):
            q = e.copy()
            q[:, u] -= du
            q[:, v] -= dv
            return index[tuple(q.T)]
        quad = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1)
        flip = ~A[tuple(e.T)]
        quad[flip] = quad[flip][:, ::-1]
        quads.append(quad)
    return verts, np.concatenate(quads)


def body_field(parts):
    """Union of all parts, pressed in wherever two different muscles meet. Also how deep in a crease each point is, from -1 (ridge) to 1."""
    nx = int(np.ceil(.70 / CELL))
    origin = np.array([-nx * CELL, -.02, -.20])
    shape = (2 * nx + 1, int(1.90 / CELL), int(.44 / CELL))
    d1 = np.full(shape, .05, np.float32)
    d2 = np.full(shape, .05, np.float32)
    # Which muscle group the nearest two parts belong to. Right and left count as different.
    g1, g2 = np.zeros(shape, np.int16), np.zeros(shape, np.int16)
    groups = {}
    # Bones, head and hands melt into one shape first: grooves belong between muscles only
    db = np.full(shape, .05, np.float32)
    for part in sorted(parts, key=lambda q: q.kind == "muscle"):
        pad = part.r.max() + .022
        lo = np.maximum(((part.p.min(0) - pad - origin) / CELL).astype(int), 0)
        hi = np.minimum(((part.p.max(0) + pad - origin) / CELL).astype(int) + 1, shape)
        ax = [origin[i] + np.arange(lo[i], hi[i]) * CELL for i in range(3)]
        pts = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
        f = part.eval(pts).reshape(hi - lo).astype(np.float32)
        gid = groups.setdefault(part.group, len(groups) + 1)
        sides = [(slice(lo[0], hi[0]), f, gid)]
        if part.kind != "centre":
            sides.append((slice(shape[0] - hi[0], shape[0] - lo[0]), f[::-1], gid + 100))
        for sx, ff, g in sides:
            box = (sx, slice(lo[1], hi[1]), slice(lo[2], hi[2]))
            if part.kind != "muscle":
                a = db[box]
                k = .004 if part.name.startswith(("finger", "thumb", "toe")) else .030
                h = np.maximum(k - np.abs(a - ff), 0) / k
                a[:] = np.minimum(a, ff) - h * h * k * .25
                continue
            a, b, ga, gb = d1[box], d2[box], g1[box], g2[box]
            first, second = ff < a, ff < b
            gb[:] = np.where(first, ga, np.where(second, g, gb))
            b[:] = np.where(first, a, np.minimum(b, ff))
            a[:] = np.where(first, ff, a)
            ga[:] = np.where(first, g, ga)
    depth = np.ones(shape, np.float32)
    for name, k in SHEET.items():
        for g in (groups[name], groups[name] + 100):
            depth[(g1 == g) & (g2 == g) & (db > d2)] = k
    del g1, g2
    d2 = np.where(db < d1, d1, np.minimum(d2, db))
    d1 = np.minimum(d1, db)
    gap = d2 - d1
    soft = np.maximum(BLEND - gap, 0) / BLEND
    F = d1 - soft * soft * BLEND * .25 + (GROOVE + BLEND * .25) * depth * np.exp(-(gap / .0040) ** 2)
    del d1, d2, db, gap, soft, depth
    for _ in range(2):
        for ax in range(3):
            F = smooth_axis(F, ax)
    # A point on a flat surface has body on half of its surroundings, one in a crease has more
    solid = (F < 0).astype(np.float32)
    crease = sum(k * (box_blur(solid, r) - .5) for r, k in ((3, 1.6), (8, 1.9)))
    return F, crease, origin


def box_blur(a, r):
    """Average over a cube of 2r + 1 cells, twice, so it has no hard edges."""
    for ax in (0, 1, 2) * 2:
        c = np.cumsum(np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(3)], mode="edge"), axis=ax, dtype=np.float32)
        n = a.shape[ax]
        a = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(n), ax)) / (2 * r + 1)
    return a


def sample(field, origin, x):
    """Reads a grid between its points."""
    q = np.clip((x - origin) / CELL, 0, np.array(field.shape) - 1.001)
    i, f = q.astype(int), q % 1
    out = np.zeros(len(x))
    for c in np.ndindex(2, 2, 2):
        out += field[tuple((i + c).T)] * np.prod(np.where(c, f, 1 - f), axis=1)
    return out


def nearest(parts, x):
    """Which part each point belongs to, with its fibre coordinates."""
    best = np.full(len(x), np.inf)
    who, uv = np.zeros(len(x), int), np.zeros((len(x), 2))
    for i, (part, side) in enumerate(parts):
        q = x * FLIP if side < 0 else x
        m = np.where((np.abs(q - np.clip(q, part.p.min(0) - part.r.max() - .03, part.p.max(0) + part.r.max() + .03)) < 1e-9).all(1))[0]
        if not len(m):
            continue
        f = part.eval(q[m])
        k = m[f < best[m]]
        if len(k):
            fk, u, v = part.eval(q[k], True)
            best[k], who[k], uv[k] = fk, i, np.stack([u, v], 1)
    return who, uv


def seg_dist(x, a, b):
    ab = b - a
    t = np.clip((x - a) @ ab / (ab @ ab), 0, 1)
    return np.linalg.norm(x - a - t[:, None] * ab, axis=1)


def main():
    J = skeleton(SEX)
    left = [Part(*m) for m in muscles(SEX)]
    F, crease, origin = body_field(left)
    verts, quads = surface_nets(F, origin)
    print(f"raw mesh {len(verts)} verts")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    to_b = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)  # Y up to Blender's Z up
    from_b = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
    me = bpy.data.meshes.new("raw")
    me.from_pydata(to_b(verts).tolist(), [], quads.tolist())
    ob = bpy.data.objects.new("raw", me)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    # Drop anything not attached to the body
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    s = ob.modifiers.new("s", "SMOOTH")
    s.factor, s.iterations = .5, 2
    dm = ob.modifiers.new("d", "DECIMATE")
    dm.ratio = FACES / (len(quads) * 2)
    dm.use_symmetry, dm.symmetry_axis = True, "X"
    tr = ob.modifiers.new("t", "TRIANGULATE")
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get("co", co)
    x = from_b(co.reshape(-1, 3))
    # Surface angles come from the sculpt, not from the triangles, so the light runs smoothly over them
    step = np.eye(3) * CELL * 1.2
    nor = np.stack([sample(F, origin, x + d) - sample(F, origin, x - d) for d in step], 1)
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12
    cave = np.clip(sample(crease, origin, x), -1, 1)
    del F, crease
    tri = np.empty(len(me.polygons) * 3, int)
    me.polygons.foreach_get("vertices", tri)
    tri = tri.reshape(-1, 3)
    print(f"mesh {n} verts {len(tri)} tris")

    parts = []
    for p in left:
        parts.append((p, 1))
        if p.kind != "centre":
            parts.append((p, -1))

    # Bone weights: near bones win, only bones the muscle crosses count, then blended so joints bend softly
    names = CENTRE + [f"{b}_{s}" for b in PARENT if b not in CENTRE for s in "lr"]
    bid = {b: i for i, b in enumerate(names)}
    side = lambda p, s: p * FLIP if s == "r" else p

    def full(b, s):
        return b if b in CENTRE else f"{b}_{'l' if s > 0 else 'r'}"

    segs = {}
    for b in names:
        base, _, s = b.partition("_")
        a, c = side(J[base], s), side(J[TAIL[base]], s)
        if base == "hips":
            a, c = np.array([-.07, .965, -.01]), np.array([.07, .965, -.01])
        segs[b] = (a, c)
    who, _ = nearest(parts, x)

    def trunk(p, s, pts):
        """The bones the trunk end of a shoulder muscle follows, and how much at each point."""
        blade = SHOULDER[p.name][0]
        low = np.interp(pts[:, 1], [1.10, 1.25], [1, 0]) if p.group == "lats" else np.zeros(len(pts))
        return {full("clavicle", s): blade + 0 * low, "spine": (1 - blade) * low, "chest": (1 - blade) * (1 - low)}

    guides, first = [], {}
    for i, (p, s) in enumerate(parts):
        if p.name not in SHOULDER:
            continue
        first[i] = len(guides)
        _, leave, power = SHOULDER[p.name]
        flip = FLIP if s < 0 else np.ones(3)
        wrap = p.group == "shoulders"
        for t in WRAP_GUIDES if wrap else GUIDES:
            at = lambda arr: np.array([np.interp(t * p.s[-1], p.s, arr[:, k]) for k in range(3)]) * flip
            if wrap:
                go = np.clip((t - leave) / (power - leave), 0, 1)
                pull, rise = go * go * (3 - 2 * go), 6 * go * (1 - go) / (power - leave)
            else:
                go = max((t - leave) / (1 - leave), 0)
                pull, rise = go ** power, power * go ** (power - 1) / (1 - leave)
            guides.append({**({"wrap": True} if wrap else {}), "at": at(p.p).round(5).tolist(), "along": (at(p.tan) * p.s[-1]).round(5).tolist(), "tip": (p.p[-1] * flip).round(5).tolist(),
                           "pull": round(float(pull), 4), "rise": round(float(rise), 4), "arm": bid[full("upperArm", s)],
                           "trunk": [[bid[b], round(float(w[0]), 4)] for b, w in trunk(p, s, at(p.p)[None]).items() if w[0] > 0]})
    Wt = np.zeros((n, len(names) + len(guides)))
    for i, (p, s) in enumerate(parts):
        m = np.where(who == i)[0]
        if not len(m):
            continue
        for b in p.bones:
            opts = [full(b, 1), full(b, -1)] if p.kind == "centre" and b not in CENTRE else [full(b, s)]
            for bone in opts:
                Wt[m, bid[bone]] = 1 / (seg_dist(x[m], *segs[bone]) + .004) ** 5
        if p.name in SHOULDER:
            # Between two knots a vertex blends the two guides. Below the first one it stays with the trunk.
            along = p.eval(x[m] * FLIP if s < 0 else x[m], True)[2]
            # The shoulder muscle's far half is on the arm itself. The others only hang from it, or they would flare out when it goes up.
            wrap = p.group == "shoulders"
            knots = [.1, *WRAP_GUIDES, WRAP[1] + .05] if wrap else [.1, *GUIDES]
            hat = [np.interp(along, knots, np.eye(len(knots))[k]) for k in range(len(knots))]
            Wt[m] = 0
            for bone, w in trunk(p, s, x[m]).items():
                Wt[m, bid[bone]] = hat[0] * w
            for k in range(len(WRAP_GUIDES if wrap else GUIDES)):
                Wt[m, len(names) + first[i] + k] = hat[k + 1]
            if wrap:
                Wt[m, bid[full("upperArm", s)]] = hat[-1]
    Wt /= Wt.sum(1, keepdims=True)
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=n)[:, None]
    for _ in range(14):
        acc = np.zeros_like(Wt)
        np.add.at(acc, e[:, 0], Wt[e[:, 1]])
        Wt = .4 * Wt + .6 * acc / np.maximum(deg, 1)
    top = np.argsort(-Wt, 1)[:, 4:]
    np.put_along_axis(Wt, top, 0, 1)
    Wt /= Wt.sum(1, keepdims=True)

    # Give every muscle its own vertices, so fibre coordinates never blend across a groove
    fw, _ = nearest(parts, x[tri].mean(1))

    def inner(label, reach):
        """How far each vertex is from where the label changes: 0 on the border, 15 from `reach` metres on."""
        lo, hi = np.full(n, 10 ** 6), np.full(n, -1)
        np.minimum.at(lo, tri.ravel(), np.repeat(label, 3))
        np.maximum.at(hi, tri.ravel(), np.repeat(label, 3))
        d, long = np.where(lo == hi, reach, 0.0), np.linalg.norm(x[e[:, 0]] - x[e[:, 1]], axis=1)
        for _ in range(6):
            np.minimum.at(d, e[:, 0], d[e[:, 1]] + long)
        return np.round(np.minimum(d / reach, 1) * 15).astype(int)

    kinds = sorted({p.group for p, _ in parts})
    # The app fades a muscle's bulge at the edge of the muscle, and its colour at the edge of the group
    rim = inner(fw, .008) + 16 * inner(np.array([kinds.index(p.group) for p, _ in parts])[fw], .005)
    key = tri.reshape(-1) * 1000 + np.repeat(fw, 3)
    uniq, inv = np.unique(key, return_inverse=True)
    src, own = uniq // 1000, uniq % 1000
    X, N, W4 = x[src], nor[src], Wt[src]
    uv = np.zeros((len(uniq), 2))
    for i, (p, s) in enumerate(parts):
        m = own == i
        if m.any():
            _, u, v = p.eval(X[m] * FLIP if s < 0 else X[m], True)
            uv[m] = np.stack([u, v], 1)

    out = bpy.data.meshes.new("figure")
    out.from_pydata(to_b(X).tolist(), [], inv.reshape(-1, 3).tolist())
    out.polygons.foreach_set("use_smooth", np.ones(len(tri), bool))
    layer = out.uv_layers.new(name="fibre")
    # Metres around the muscle are scaled up so they survive compression
    luv = np.stack([uv[inv, 0] * 10, 1 - uv[inv, 1]], 1)
    layer.data.foreach_set("uv", luv.astype(np.float32).ravel())
    at = out.attributes.new("_PART", "FLOAT", "POINT")
    at.data.foreach_set("value", own.astype(np.float32))
    out.normals_split_custom_set_from_vertices(to_b(N).tolist())
    fig = bpy.data.objects.new("figure", out)
    bpy.context.collection.objects.link(fig)
    bpy.data.objects.remove(ob)

    os.makedirs(OUT, exist_ok=True)

    # The app's own format: 24 bytes per vertex, no loader needed
    lo, hi = X.min(0), X.max(0)
    q = np.zeros(len(X), np.dtype([("p", "<u2", 3), ("part", "<u2"), ("n", "i1", 4), ("uv", "<i2", 2), ("j", "u1", 4), ("w", "u1", 4)]))
    q["p"] = np.round((X - lo) / (hi - lo) * 65535)
    q["part"] = own + 256 * rim[src]
    q["n"][:, :3] = np.round(N * 127)
    q["n"][:, 3] = np.round(cave[src] * 127)
    q["uv"] = np.round(np.clip(uv / [.16, 1], -1, 1) * 32767)
    order = np.argsort(-W4, 1)[:, :4]
    ww = np.round(np.take_along_axis(W4, order, 1) * 255).astype(int)
    ww[:, 0] += 255 - ww.sum(1)
    q["j"], q["w"] = order, ww
    assert len(X) < 65536
    with open(os.path.join(OUT, f"{SEX}.bin"), "wb") as fh:
        fh.write(q.tobytes())
        fh.write(inv.astype("<u2").tobytes())

    data = []
    for p, s in parts:
        end = lambda i: (p.p[i] * (FLIP if s < 0 else 1)).round(4).tolist()
        # The bone each end moves with, used to measure the muscle's length in any pose
        near = lambda i: min((full(b, s) for b in p.bones), key=lambda b: seg_dist(np.array([end(i)]), *segs[b])[0])
        data.append({"name": p.name, "group": p.group, "side": "" if p.kind == "centre" else "l" if s > 0 else "r",
                     "path": [end(i) for i in np.linspace(0, len(p.p) - 1, 4).astype(int)],
                     "bones": [near(i) for i in np.linspace(0, len(p.p) - 1, 4).astype(int)]})
    joints = {b: side(J[b.partition("_")[0]], b.partition("_")[2]).round(5).tolist() for b in names}
    tips = {f"{t}_{s}": side(J[t], s).round(5).tolist() for t in ("fingersTip", "toesTip") for s in "lr"}
    parent = {b: (lambda q: None if q is None else q if q in CENTRE else f"{q}_{b[-1]}")(PARENT[b.partition("_")[0]]) for b in names}
    json.dump({"verts": len(X), "tris": len(tri), "min": lo.round(5).tolist(), "size": (hi - lo).round(5).tolist(), "bones": names, "parts": data, "guides": guides, "joints": joints, "tips": tips, "parent": parent}, open(os.path.join(OUT, f"{SEX}.json"), "w"), separators=(",", ":"))
    print("size", os.path.getsize(os.path.join(OUT, f"{SEX}.bin")) // 1024, "KB")
    if PREVIEW:
        preview(fig, own, parts)


def preview(fig, own, parts):
    col = fig.data.color_attributes.new("c", "BYTE_COLOR", "POINT")
    groups = sorted({p.group for p, _ in parts})
    pal = {g: np.array([.45 + .4 * np.sin(i * 2.4), .45 + .4 * np.sin(i * 2.4 + 2), .45 + .4 * np.sin(i * 2.4 + 4), 1]) for i, g in enumerate(groups)}
    pal["body"] = np.array([.62, .62, .62, 1])
    cc = np.array([pal[p.group] for p, _ in parts])[own]
    col.data.foreach_set("color", cc.astype(np.float32).ravel())
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light, sh.color_type, sh.show_cavity, sh.cavity_type = "STUDIO", "VERTEX", True, "BOTH"
    sc.render.resolution_x, sc.render.resolution_y = 900, 1100
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type, cam.data.ortho_scale = "ORTHO", 1.95
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    for name, a in (("front", 0), ("back", 180), ("side", 90), ("quarter", 35)):
        r = np.radians(a)
        cam.location = (5 * np.sin(r), -5 * np.cos(r), .9)
        cam.rotation_euler = (np.pi / 2, 0, r)
        sc.render.filepath = PREVIEW.replace(".png", f"_{name}.png")
        bpy.ops.render.render(write_still=True)


main()
