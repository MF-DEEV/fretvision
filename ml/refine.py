"""Snaps a rough neck estimate to the image: fret wires and fretboard edges.

The frame is warped into template space (millimetres along/across the neck), where
fret wires are near-vertical bright ridges at known positions and the fretboard edges
are near-horizontal lines. Each wire and edge is found with a per-row/column search and
a RANSAC line fit, their intersections become keypoint observations, and a new
homography is fitted to them. Two or three rounds remove tracking drift.
"""

from dataclasses import dataclass

import cv2
import numpy as np

SCALE_MM = 650.0
NUT_W, F12_W = 52.0, 62.0
FRETS = 12
KEYPOINTS = (FRETS + 1) * 2
RES = 3.0  # canonical px per mm
X0, X1 = -12.0, 340.0  # mm along the neck covered by the canonical image
Y0, Y1 = -40.0, 40.0  # mm across


def fret_x(n: float) -> float:
    return SCALE_MM * (1 - 2 ** (-n / 12))


def half_width(x: float) -> float:
    return (NUT_W + (F12_W - NUT_W) * x / fret_x(12)) / 2


def template_points() -> np.ndarray:
    pts = np.empty((KEYPOINTS, 2))
    for f in range(FRETS + 1):
        x = fret_x(f)
        pts[2 * f] = (x, -half_width(x))
        pts[2 * f + 1] = (x, half_width(x))
    return pts


TEMPLATE = template_points()
CANON = np.array([[1 / RES, 0, X0], [0, 1 / RES, Y0], [0, 0, 1]])  # canonical px -> mm
SIZE = (int((X1 - X0) * RES), int((Y1 - Y0) * RES))


def u_of(x: float) -> float:
    return (x - X0) * RES


def v_of(y: float) -> float:
    return (y - Y0) * RES


def project(h: np.ndarray, pts: np.ndarray) -> np.ndarray:
    return cv2.perspectiveTransform(pts.reshape(-1, 1, 2).astype(np.float64), h).reshape(-1, 2)


def fit_h(src: np.ndarray, dst: np.ndarray) -> np.ndarray | None:
    if len(src) < 4:
        return None
    h, _ = cv2.findHomography(src.astype(np.float64), dst.astype(np.float64), 0)
    return h


def rectify(gray: np.ndarray, h: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    m = h @ CANON  # canonical px -> image px
    flags = cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP
    canon = cv2.warpPerspective(gray, m, SIZE, flags=flags, borderValue=0)
    valid = cv2.warpPerspective(np.full(gray.shape, 255, np.uint8), m, SIZE, flags=flags)
    return canon.astype(np.float32), valid > 250


def rectify_color(img: np.ndarray, h: np.ndarray) -> np.ndarray:
    m = h @ CANON
    return cv2.warpPerspective(img, m, SIZE, flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)


def ransac_line(a: np.ndarray, b: np.ndarray, tol: float, iters: int = 200, seed: int = 0):
    """Fits b = p + q * a robustly. Returns (p, q, inlier mask) or None."""
    n = len(a)
    if n < 6:
        return None
    rng = np.random.default_rng(seed)
    best = None
    for _ in range(iters):
        i, j = rng.choice(n, 2, replace=False)
        if a[i] == a[j]:
            continue
        q = (b[j] - b[i]) / (a[j] - a[i])
        p = b[i] - q * a[i]
        inl = np.abs(b - (p + q * a)) < tol
        if best is None or inl.sum() > best.sum():
            best = inl
    if best is None or best.sum() < 6:
        return None
    q, p = np.polyfit(a[best], b[best], 1)
    inl = np.abs(b - (p + q * a)) < tol
    return p, q, inl


def subpixel(row: np.ndarray, i: int) -> float:
    if 0 < i < len(row) - 1:
        l, c, r = row[i - 1], row[i], row[i + 1]
        d = l - 2 * c + r
        if d < 0:
            return i + 0.5 * (l - r) / d
    return float(i)


@dataclass
class Line:
    p: float
    q: float
    support: float  # fraction of searched rows/columns that agree


def find_wire(resp, valid, n: int, peak_floor: float) -> Line | None:
    """Wire n as u = p + q * v, searched near its expected position."""
    x = fret_x(n)
    spacing = (fret_x(n) - fret_x(n - 1)) if n > 0 else fret_x(1)
    hw = half_width(x)
    u0, du = u_of(x), 0.3 * spacing * RES
    lo, hi = int(max(0, u0 - du)), int(min(SIZE[0] - 1, u0 + du))
    v_lo, v_hi = int(v_of(-hw + 1.5)), int(v_of(hw - 1.5))
    rows = np.arange(v_lo, v_hi)
    win = resp[v_lo:v_hi, lo : hi + 1]
    ok_rows = valid[v_lo:v_hi, lo : hi + 1].all(axis=1)
    idx = win.argmax(axis=1)
    peaks = win[np.arange(len(rows)), idx]
    keep = ok_rows & (peaks > peak_floor)
    if keep.sum() < 0.25 * len(rows):
        return None
    us = np.array([lo + subpixel(win[k], idx[k]) for k in np.flatnonzero(keep)])
    vs = rows[keep].astype(np.float64)
    fit = ransac_line(vs, us, tol=1.5)
    if fit is None:
        return None
    p, q, inl = fit
    support = inl.sum() / len(rows)
    if support < 0.25 or abs(q) > 0.3:
        return None
    return Line(p, q, support)


def find_edge(canon, valid, side: int) -> Line | None:
    """Fretboard edge as v = p + q * u, sampled between the wires.

    The edge is where the board ends: on its inner side the brightness matches the
    board (measured deeper inside), on the outer side it does not. The outer E string,
    4-6 mm inside the edge, is the opposite case (board outside, string inside), so it
    cannot win. Band medians also ignore thin strings crossing a band.
    """
    sign = -1 if side == 0 else 1  # bass edge has smaller v
    inward = -sign
    gap, band = 1, int(3.0 * RES)
    reach = int(4.0 * RES)
    offs = np.arange(band)
    us, vs = [], []
    for f in range(FRETS):
        a, b = fret_x(f), fret_x(f + 1)
        for x in np.linspace(a + 0.25 * (b - a), b - 0.25 * (b - a), 4):
            u = round(u_of(x))
            hw = half_width(x)
            v0 = round(v_of(sign * hw))
            deep = sorted((round(v_of(sign * (hw - 7))), round(v_of(sign * (hw - 17)))))
            lo, hi = v0 - reach - gap - band, v0 + reach + gap + band
            if min(lo, deep[0]) < 0 or max(hi, deep[1]) >= SIZE[1] or u < 1 or u >= SIZE[0] - 1:
                continue
            if not valid[min(lo, deep[0]) : max(hi, deep[1]) + 1, u].all():
                continue
            strip = canon[:, u - 1 : u + 2].mean(axis=1)
            board = float(np.median(strip[deep[0] : deep[1]]))
            col = strip[lo : hi + 1]
            cand = np.arange(gap + band, len(col) - gap - band)
            above = np.median(col[cand[:, None] - gap - band + offs], axis=1)
            below = np.median(col[cand[:, None] + gap + offs], axis=1)
            inner, outer = (below, above) if inward > 0 else (above, below)
            score = np.abs(outer - board) - np.abs(inner - board)
            i = int(score.argmax())
            if score[i] <= 5:
                continue  # no contrast here (hand, same colour behind)
            # medians pick the right edge but have a flat top; the gradient places it
            coarse = cand[i]
            grad = np.gradient(col)
            # expected sign of d(brightness)/dv at the edge, walking along +v
            pol = np.sign(inner[i] - outer[i]) * inward
            w0, w1 = max(1, coarse - 4), min(len(col) - 2, coarse + 4)
            g = pol * grad[w0 : w1 + 1]
            j = int(g.argmax())
            if g[j] <= 0:
                continue
            us.append(u)
            vs.append(lo + w0 + subpixel(g, j))
    if len(us) < 8:
        return None
    fit = ransac_line(np.array(us, float), np.array(vs), tol=1.0)
    if fit is None:
        return None
    p, q, inl = fit
    support = inl.sum() / (FRETS * 4)
    return Line(p, q, support) if support >= 0.3 else None


NUT_OK = 0.5


def nut_score(img: np.ndarray, h: np.ndarray) -> float | None:
    """How much the strip just before x = 0 looks like the nut, -1..1 (None: off-frame).

    The fret pattern is self-similar (a shift by k frets is an affine map), so only the
    nut tells which fret is which. Brightness alone fails next to fingers, since skin is
    as bright as bone. Bone is cream (Lab b well above a, a low), skin is pink, and the
    nut spans the whole width, so the score is the share of rows across the neck that
    are bone right before x = 0 minus the share right after it.
    """
    hw = half_width(0)
    v0, v1 = int(v_of(-hw + 3)), int(v_of(hw - 3))
    u_lo, u_hi = int(u_of(-4.5)), int(u_of(4.5))
    m = h @ CANON
    flags = cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP
    valid = cv2.warpPerspective(np.full(img.shape[:2], 255, np.uint8), m, SIZE, flags=flags)
    if not (valid[v0:v1, u_lo:u_hi] > 250).all():
        return None
    color = cv2.warpPerspective(img, m, SIZE, flags=flags)

    def bone_rows(x0: float, x1: float) -> float:
        lab = cv2.cvtColor(color[v0:v1, int(u_of(x0)) : int(u_of(x1))], cv2.COLOR_BGR2LAB)
        lab = lab.astype(np.float32)
        light = np.median(lab[..., 0], axis=1) * 100 / 255
        a = np.median(lab[..., 1] - 128, axis=1)
        warmth = np.median(lab[..., 2] - lab[..., 1], axis=1)  # b - a
        return float(np.mean((a < 9) & (warmth > 14) & (light > 70)))

    return bone_rows(-4.5, -1.0) - bone_rows(1.0, 4.5)


def nut_state(img: np.ndarray, h: np.ndarray) -> str:
    """'ok', 'missing' (visible but not there, or covered) or 'hidden' (off-frame)."""
    s = nut_score(img, h)
    return "hidden" if s is None else "ok" if s >= NUT_OK else "missing"


def best_shift(img: np.ndarray, h: np.ndarray, shifts=(-2, -1, 1, 2)) -> int:
    """Whole-fret shift whose nut evidence clearly beats the current estimate, else 0."""
    base = nut_score(img, h)
    base = -1.0 if base is None else base
    best, best_s = 0, base
    for k in shifts:
        s = nut_score(img, h @ fret_shift(k))
        if s is not None and s > best_s:
            best, best_s = k, s
    return best if best and best_s >= NUT_OK and best_s - base >= 0.2 else 0


@dataclass
class Refined:
    h: np.ndarray
    points: np.ndarray  # (KEYPOINTS, 2) image px
    rms: float  # residual of the observations, image px
    wires: int  # wires found (of FRETS)
    nut: str  # 'ok', 'missing' or 'hidden'
    ok: bool


def refine_once(img: np.ndarray, h: np.ndarray):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    canon, valid = rectify(gray, h)
    g = cv2.GaussianBlur(canon, (0, 0), sigmaX=2.0, sigmaY=3.0)
    resp = -cv2.Sobel(g, cv2.CV_32F, 2, 0, ksize=5)  # bright vertical ridges
    board = valid.copy()
    board[: int(v_of(-NUT_W / 2)), :] = False
    board[int(v_of(NUT_W / 2)) :, :] = False
    floor = 2.0 * float(np.median(np.abs(resp[board]))) if board.any() else 0.0
    wires = {n: w for n in range(1, FRETS + 1) if (w := find_wire(resp, valid, n, floor))}
    edges = [find_edge(canon, valid, s) for s in (0, 1)]
    nut = nut_state(img, h)
    if len(wires) < 4 or None in edges:
        return None
    # the nut is only a check: its face is a weak step in bright light and pulled the
    # fit around, while wires and edges alone place it within half a pixel
    ids, obs = [], []
    for n, w in wires.items():
        for side, e in enumerate(edges):
            # u = w.p + w.q * v and v = e.p + e.q * u
            u = (w.p + w.q * e.p) / (1 - w.q * e.q)
            v = e.p + e.q * u
            ids.append(2 * n + side)
            obs.append((u / RES + X0, v / RES + Y0))  # template mm under the old h
    obs_img = project(h, np.array(obs))
    src = TEMPLATE[ids]
    # drop wires that disagree with the rest (finger edge taken for a wire)
    rh, inl = cv2.findHomography(src, obs_img, cv2.RANSAC, 3.0)
    if rh is None:
        return None
    keep = inl.ravel().astype(bool)
    if keep.sum() < 8:
        return None
    new_h = fit_h(src[keep], obs_img[keep])
    if new_h is None:
        return None
    res = np.linalg.norm(project(new_h, src[keep]) - obs_img[keep], axis=1)
    found = len({i // 2 for i, k in zip(ids, keep) if k and i >= 2})
    return new_h, float(np.sqrt(np.mean(res**2))), found, nut


def refine(img: np.ndarray, h: np.ndarray, rounds: int = 3) -> Refined:
    """img is a BGR frame, h maps template mm to its pixels."""
    cur, rms, nw = h, float("inf"), 0
    for _ in range(rounds):
        out = refine_once(img, cur)
        if out is None:
            break
        new_h, rms, nw, _ = out
        shift = np.max(np.linalg.norm(project(new_h, TEMPLATE) - project(cur, TEMPLATE), axis=1))
        cur = new_h
        if shift < 0.1:
            break
    nut = nut_state(img, cur)
    ok = nw >= 5 and rms < 2.0  # fit quality only, callers judge the nut
    return Refined(cur, project(cur, TEMPLATE), rms, nw, nut, ok)


def fret_shift(k: int) -> np.ndarray:
    """Template map sending fret n to fret n + k (x -> a + b x is exact for any k)."""
    b = 2 ** (-k / 12)
    return np.array([[b, 0, SCALE_MM * (1 - b)], [0, b, 0], [0, 0, 1]])


def recover(img: np.ndarray, r: Refined) -> Refined | None:
    """Undoes a slide by whole frets when the nut clearly sits elsewhere."""
    k = best_shift(img, r.h)
    if not k:
        return None
    cand = refine(img, r.h @ fret_shift(k))
    return cand if cand.ok and cand.nut == "ok" else None


def acquire(img: np.ndarray, h: np.ndarray, shifts=(0.0, -0.5, 0.5, -1.0, 1.0)) -> Refined:
    """Refine from a coarse guess (e.g. the network) with a wider capture range.

    A single refinement only snaps estimates within about a third of a fret spacing,
    so start from several slides along the neck. Only the nut can tell slides apart
    (more wires is no proof: a slide towards the body also finds fret 13), so a
    candidate the nut confirms wins; without that, the one closest to the guess.
    """
    guess = project(h, TEMPLATE)
    cands: list[tuple[Refined, float]] = []
    for k in shifts:
        r = refine(img, h @ fret_shift(k))
        if not r.ok:
            continue
        if (fixed := recover(img, r)) is not None:
            r = fixed
        moved = float(np.median(np.linalg.norm(r.points - guess, axis=1)))
        cands.append((r, moved))
    if not cands:
        return refine(img, h)
    confirmed = [c for c in cands if c[0].nut == "ok"]
    if confirmed:
        return min(confirmed, key=lambda c: (-c[0].wires, c[0].rms))[0]
    return min(cands, key=lambda c: c[1])[0]


def h_from_points(points: np.ndarray) -> np.ndarray | None:
    return fit_h(TEMPLATE, np.asarray(points, float)[:, :2])
