"""Measures where the strings are seen in the rectified neck (STRING_Y_MM in the app).

Each labelled frame is rectified with its label's homography (refine.CANON, 3 px/mm).
Across the neck the strings are thin bright lines, so per strip between two fret wires
the ridge response (negative second derivative across, smoothed along) has a peak on
each visible string; skin is masked out. The peaks are assigned to strings (the prior
model moved by the best common shift), each string gets a straight line per frame, and
the population line of each string is fitted with every frame's own shift a + b x taken
out (the camera angle and the edge fit vary per clip; the app reads that shift live).

    uv run python strings.py --step 4          # every 4th labelled frame of all clips
"""

import argparse
import glob
import json
from pathlib import Path

import cv2
import numpy as np

import refine as R

DATA = Path(__file__).resolve().parent / "data"
X12 = R.fret_x(12)
# the assumed model the app used before the measurement: inset from each edge as a
# fraction of the board width, 0.077 at the nut -> 0.097 at the 12th fret
OLD_INSET = (0.077, 0.097)


def half(x):
    return (R.NUT_W + (R.F12_W - R.NUT_W) * np.asarray(x, float) / X12) / 2


def old_model(s: int, x):
    t = np.clip(np.asarray(x, float) / X12, 0, 1)
    ins = OLD_INSET[0] + (OLD_INSET[1] - OLD_INSET[0]) * t
    return -half(x) + 2 * half(x) * (ins + (1 - 2 * ins) * (6 - s) / 5)


def strips():
    out = []
    for n in range(1, R.FRETS + 1):
        a, b = R.fret_x(n - 1) + 1.8, R.fret_x(n) - 1.8
        k = max(1, round((b - a) / 5))
        out += [(a + (b - a) * i / k, a + (b - a) * (i + 1) / k) for i in range(k)]
    return out


def skin_mask(color: np.ndarray) -> np.ndarray:
    ycc = cv2.cvtColor(color, cv2.COLOR_BGR2YCrCb).astype(np.int16)
    y, cr, cb = ycc[..., 0], ycc[..., 1], ycc[..., 2]
    m = ((y > 90) & (cr > 138) & (cr < 180) & (cb > 85) & (cb < 128)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((11, 5), np.uint8))  # strings are thin
    return cv2.dilate(m, np.ones((7, 7), np.uint8)) > 0


def frame_peaks(img: np.ndarray, h: np.ndarray) -> np.ndarray:
    """(x mm, y mm, strength) of string-like ridge peaks across the neck."""
    color = R.rectify_color(img, h)
    gray, valid = R.rectify(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), h)
    g = cv2.GaussianBlur(gray, (0, 0), sigmaX=4.0, sigmaY=1.2)
    ridge = -cv2.Sobel(g, cv2.CV_32F, 0, 2, ksize=3)
    ok = valid & ~skin_mask(color)
    res = []
    for a, b in strips():
        u0, u1 = int(R.u_of(a)), int(R.u_of(b))
        hw = R.half_width(0.5 * (a + b))
        v0, v1 = int(R.v_of(-hw - 2.0)), int(R.v_of(hw + 2.0))
        blk, m = ridge[v0:v1, u0:u1], ok[v0:v1, u0:u1]
        cov = m.mean(axis=1)
        if (cov > 0.5).mean() < 0.8:
            continue  # mostly covered
        prof = np.where(m, blk, 0).sum(axis=1) / np.maximum(1, m.sum(axis=1))
        prof[cov <= 0.5] = np.nan
        scale = np.nanmedian(np.abs(prof)) + 1e-6
        for i in range(1, len(prof) - 1):
            c = prof[i]
            if np.isfinite(c) and c > prof[i - 1] and c >= prof[i + 1] and c >= 2.5 * scale:
                y = (v0 + R.subpixel(np.nan_to_num(prof), i)) / R.RES + R.Y0
                res.append((0.5 * (a + b), y, c / scale))
    return np.array(res).reshape(-1, 3)


def line_fit(x, y, w, tol=0.7, iters=150, seed=0):
    """Robust y = a + b x; (a, b, inliers, x_min, x_max) or None."""
    if len(x) < 6:
        return None
    rng = np.random.default_rng(seed)
    best, best_score = None, -1.0
    for _ in range(iters):
        i, j = rng.choice(len(x), 2, replace=False)
        if abs(x[i] - x[j]) < 30:
            continue
        b = (y[j] - y[i]) / (x[j] - x[i])
        inl = np.abs(y - (y[i] + b * (x - x[i]))) < tol
        if w[inl].sum() > best_score:
            best, best_score = inl, w[inl].sum()
    if best is None or best.sum() < 6:
        return None
    for _ in range(2):
        b, a = np.polyfit(x[best], y[best], 1, w=np.sqrt(w[best]))
        best = np.abs(y - (a + b * x)) < tol
        if best.sum() < 6 or np.ptp(x[best]) < 80:
            return None
    return float(a), float(b), int(best.sum()), float(x[best].min()), float(x[best].max())


def fit_frame(peaks: np.ndarray, prior) -> dict:
    """Per-string lines for one frame; prior(s, x) -> y mm guides the assignment."""
    x, y, s = peaks.T
    keep = (y + half(x) > 1.2) & (half(x) - y > 1.2)  # the board edge shows as a rim
    x, y, s = x[keep], y[keep], np.minimum(s[keep], 10)
    if len(x) < 20:
        return {}
    pred = np.stack([prior(k, x) for k in range(1, 7)])
    gap = np.abs(pred[0] - pred[5]) / 5
    shifts = np.arange(-4.0, 4.01, 0.1)
    score = [(s * np.exp(-((np.min(np.abs(pred + d - y), 0) / 0.6) ** 2))).sum() for d in shifts]
    dist = np.abs(pred + shifts[int(np.argmax(score))] - y)
    k = np.argmin(dist, axis=0)
    ok = dist[k, np.arange(len(x))] < 0.35 * gap
    out = {}
    for st in range(1, 7):
        m = ok & (k == st - 1)
        if (r := line_fit(x[m], y[m], s[m])) is not None:
            out[st] = r
    return out


XS = np.array([R.fret_x(n) - 0.3 * (R.fret_x(n) - R.fret_x(n - 1)) for n in range(1, 13)])


def samples(fits: list[dict]):
    """(frame, string, x, y) at the press spots inside each fitted line's span."""
    rows = [
        (f, s, x, a + b * x)
        for f, fr in enumerate(fits)
        for s, (a, b, _, lo, hi) in fr.items()
        for x in XS
        if lo - 8 <= x <= hi + 8
    ]
    return np.array(rows).reshape(-1, 4)


def population(obs: np.ndarray, frames: int, iters: int = 10):
    """Per-string lines with each frame's shift a + b x removed (alternating fits)."""
    f, s, x, y = obs[:, 0].astype(int), obs[:, 1].astype(int), obs[:, 2], obs[:, 3]
    alpha, beta = np.zeros(frames), np.zeros(frames)
    for _ in range(iters):
        model = {
            k: np.polyfit(x[s == k], (y - alpha[f] - beta[f] * x)[s == k], 1)[::-1]
            for k in range(1, 7)
        }
        r = y - np.array([model[k][0] + model[k][1] * xx for k, xx in zip(s, x)])
        for i in np.unique(f):
            m = f == i
            if len(np.unique(s[m])) >= 2:
                beta[i], alpha[i] = np.polyfit(x[m], r[m], 1)
            else:
                alpha[i], beta[i] = r[m].mean(), 0.0
        used = np.unique(f)
        alpha[used] -= alpha[used].mean()
        beta[used] -= beta[used].mean()
    return model, alpha, beta


def report(name: str, err: np.ndarray, s: np.ndarray, gap: np.ndarray):
    print(f"\n{name}\n str  bias mm  rms mm  p95 mm | bias gap  rms gap  p95 gap")
    for k in [1, 2, 3, 4, 5, 6, 0]:
        m = (s == k) if k else np.ones(len(s), bool)
        e, g = err[m], err[m] / gap[m]
        print(
            f"  {k or 'all'}  {e.mean():+7.2f} {np.sqrt((e**2).mean()):7.2f} "
            f"{np.percentile(np.abs(e), 95):7.2f} | {g.mean():+7.2f} "
            f"{np.sqrt((g**2).mean()):7.2f} {np.percentile(np.abs(g), 95):7.2f}"
        )


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--step", type=int, default=4, help="every n-th labelled frame")
    ap.add_argument("--max-rms", type=float, default=1.0, help="label quality limit, px")
    ap.add_argument("--data", type=Path, default=DATA, help="folder with frames/ and labels/")
    args = ap.parse_args()
    fits, clips = [], []
    for clip in sorted(glob.glob(str(args.data / "labels" / "*"))):
        for path in sorted(glob.glob(f"{clip}/*.json"))[:: args.step]:
            with open(path) as fh:
                lab = json.load(fh)
            pts = np.array(lab["points"], float)
            if lab.get("quality") is None or lab["quality"] > args.max_rms or (pts[:, 2] < 2).any():
                continue
            img = cv2.imread(str(args.data / "frames" / lab["clip"] / (Path(path).stem + ".jpg")))
            if img is None:
                continue
            peaks = frame_peaks(img, R.h_from_points(pts[:, :2]))
            fits.append(peaks)
            clips.append(lab["clip"])
    prior = old_model
    for _ in range(3):  # assignment with the previous model as the prior
        per_frame = [fit_frame(p, prior) for p in fits]
        model, _, _ = population(samples(per_frame), len(per_frame))

        def prior(k, x, m=model):
            return m[k][0] + m[k][1] * np.asarray(x)

    obs = samples(per_frame)
    s, x, y = obs[:, 1].astype(int), obs[:, 2], obs[:, 3]
    gap = (prior(1, x) - prior(6, x)) / 5
    print(f"{len(per_frame)} frames from {len(set(clips))} clips")
    print("STRING_Y_MM (string 1..6: y at the nut, y at the 12th fret, template mm):")
    for k in range(1, 7):
        a, b = model[k]
        print(f"  [{a:.2f}, {a + b * X12:.2f}],")
    old = np.array([old_model(k, xx) for k, xx in zip(s, x)])
    report("old assumed model vs measured", old - y, s, gap)
    new = np.array([prior(k, xx) for k, xx in zip(s, x)])
    report("measured model vs measured (per-frame shift left in)", new - y, s, gap)


if __name__ == "__main__":
    main()
