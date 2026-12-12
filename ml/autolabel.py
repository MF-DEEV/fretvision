"""Labels every 10 fps frame of a clip, starting from manual seed labels.

From each seed the neck is tracked through the 30 fps proxy (Lucas-Kanade + RANSAC
homography on the neck area) and every 10 fps frame is snapped to the image with
refine.py, so errors never pile up. The nut check in refine.py stops the estimate from
sliding onto the wrong frets. Frames where refinement is unsure keep the tracked estimate
and are flagged for review (quality = null); after 2 s of that a pass stops.
"""

import argparse
import json
from pathlib import Path

import cv2
import numpy as np

import refine as rf

DATA = Path(__file__).parent / "data"
TRACK_SCALE = 0.5
STEP = 3  # proxy frames per 10 fps frame
MAX_UNSURE = 20  # frames (2 s) without a confident refinement before giving up
SLIDE_FRACTION = 0.4  # of the smallest fret spacing: larger unconfirmed moves may be slides
LK = {
    "winSize": (31, 31),
    "maxLevel": 4,
    "criteria": (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01),
}
S = np.diag([TRACK_SCALE, TRACK_SCALE, 1.0])
S_INV = np.diag([1 / TRACK_SCALE, 1 / TRACK_SCALE, 1.0])


def label_path(clip: str, t: int) -> Path:
    return DATA / "labels" / clip / f"{clip}_t{t:05d}.json"


def frame_path(clip: str, t: int) -> Path:
    return DATA / "frames" / clip / f"{clip}_t{t:05d}.jpg"


def neck_mask(shape, pts_small: np.ndarray) -> np.ndarray:
    poly = np.concatenate([pts_small[0::2], pts_small[1::2][::-1]])
    c = poly.mean(axis=0)
    poly = c + (poly - c) * 1.08
    mask = np.zeros(shape, np.uint8)
    cv2.fillPoly(mask, [np.round(poly).astype(np.int32)], 255)
    return mask


def track_step(prev: np.ndarray, cur: np.ndarray, h_prev: np.ndarray) -> np.ndarray | None:
    """Homography (template mm -> image px) on `cur`, from the one on `prev`."""
    pts_small = rf.project(S @ h_prev, rf.TEMPLATE)
    feats = cv2.goodFeaturesToTrack(
        prev,
        maxCorners=500,
        qualityLevel=0.005,
        minDistance=4,
        mask=neck_mask(prev.shape, pts_small),
        blockSize=5,
    )
    if feats is None or len(feats) < 12:
        return None
    nxt, st, _ = cv2.calcOpticalFlowPyrLK(prev, cur, feats, None, **LK)
    back, st2, _ = cv2.calcOpticalFlowPyrLK(cur, prev, nxt, None, **LK)
    fb = np.linalg.norm((feats - back).reshape(-1, 2), axis=1)
    ok = (st.ravel() == 1) & (st2.ravel() == 1) & (fb < 1.0)
    if ok.sum() < 12:
        return None
    m, inl = cv2.findHomography(feats[ok], nxt[ok], cv2.RANSAC, 1.5)
    if m is None or int(inl.sum()) < 12:
        return None
    return S_INV @ m @ S @ h_prev


def load_full(clip: str, t: int) -> np.ndarray:
    return cv2.imread(str(frame_path(clip, t)))


def load_proxy(clip: str) -> np.ndarray:
    """All proxy frames as half-res grayscale, for tracking."""
    cap = cv2.VideoCapture(str(DATA / "proxy" / f"{clip}.mp4"))
    frames = []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        frames.append(
            cv2.resize(gray, None, fx=TRACK_SCALE, fy=TRACK_SCALE, interpolation=cv2.INTER_AREA)
        )
    cap.release()
    return np.stack(frames)


def min_fret_spacing(h: np.ndarray) -> float:
    """Smallest distance between neighbouring fret points in the image, px."""
    pts = rf.project(h, rf.TEMPLATE)
    return float(np.min(np.linalg.norm(pts[2:] - pts[:-2], axis=1)))


def accept(r: rf.Refined, pred: np.ndarray) -> bool:
    """Whether to trust a refinement started from the tracked estimate `pred`.

    A slide by whole frets fits the wires perfectly and moves every point by at least
    one fret spacing. With the nut confirming the frets any correction is fine; without
    it (covered or off-frame) only corrections clearly smaller than a slide are.
    """
    if not r.ok:
        return False
    if r.nut == "ok":
        return True
    moved = np.median(np.linalg.norm(r.points - rf.project(pred, rf.TEMPLATE), axis=1))
    return moved < SLIDE_FRACTION * min_fret_spacing(pred)


def run_pass(
    clip: str, proxy: np.ndarray, t_seed: int, t_stop: int, step: int, h_seed: np.ndarray
) -> dict[int, tuple]:
    """Tracks from t_seed towards t_stop (exclusive, 10 fps units). t -> (h, rms or None)."""
    out = {}
    h = h_seed
    unsure = 0
    k = t_seed * STEP
    k_stop = t_stop * STEP
    while True:
        nk = k + step
        if nk < 0 or nk >= len(proxy) or (step > 0 and nk >= k_stop) or (step < 0 and nk <= k_stop):
            break
        pred = track_step(proxy[k], proxy[nk], h)
        h = h if pred is None else pred  # the guitar moves little in 1/30 s
        k = nk
        if k % STEP:
            continue
        t = k // STEP
        img = load_full(clip, t)
        r = rf.refine(img, h)
        # tracking can slide by whole frets in fast motion, and such a slide fits the
        # frets perfectly; the nut decides between the candidates
        if fixed := rf.recover(img, r):
            r = fixed
            h = r.h  # a whole-fret correction is a jump by design
        if not accept(r, h):
            # wider capture (several slides along the neck); accept() still rejects
            # any unconfirmed jump that could be a whole-fret slide
            r = rf.acquire(img, h)
        if accept(r, h):
            h, quality, unsure = r.h, r.rms, 0
        else:
            quality, unsure = None, unsure + 1
        out[t] = (h, quality)
        if unsure > MAX_UNSURE:
            break
    return out


def to_label(clip: str, t: int, h: np.ndarray, quality, w: int, hgt: int) -> dict:
    pts = rf.project(h, rf.TEMPLATE)
    points = [
        [round(float(x), 2), round(float(y), 2), 2 if 0 <= x < w and 0 <= y < hgt else 0]
        for x, y in pts
    ]
    return {
        "version": 1,
        "clip": clip,
        "t": t,
        "width": w,
        "height": hgt,
        "status": "labeled",
        "source": "auto",
        "pins": [],
        "points": points,
        "quality": None if quality is None else round(quality, 3),
        "reviewed": False,
    }


def autolabel_clip(clip: str, dry_run: bool = False) -> dict:
    m = json.loads((DATA / "frames" / clip / "manifest.json").read_text())
    count, w, hgt = m["count"], m["width"], m["height"]
    labels = {}
    for p in (DATA / "labels" / clip).glob("*.json"):
        lab = json.loads(p.read_text())
        labels[lab["t"]] = lab
    seeds = sorted(
        t
        for t, lab in labels.items()
        if lab["source"] == "manual" and lab["status"] == "labeled" and len(lab["points"]) == 26
    )
    stats = {"clip": clip, "seeds": len(seeds), "sure": 0, "unsure": 0, "rms": []}
    if not seeds:
        return stats

    best: dict[int, tuple] = {}

    def offer(t, h, q):
        cur = best.get(t)
        # prefer confident results, then the lower residual
        if (
            cur is None
            or (cur[1] is None and q is not None)
            or (q is not None and cur[1] is not None and q < cur[1])
        ):
            best[t] = (h, q)

    proxy = load_proxy(clip)
    for i, s in enumerate(seeds):
        h_seed = rf.h_from_points(np.array(labels[s]["points"])[:, :2])
        nxt = seeds[i + 1] if i + 1 < len(seeds) else count
        prv = seeds[i - 1] if i > 0 else -1
        for t, (h, q) in run_pass(clip, proxy, s, nxt, 1, h_seed).items():
            offer(t, h, q)
        for t, (h, q) in run_pass(clip, proxy, s, prv, -1, h_seed).items():
            offer(t, h, q)

    for t, (h, q) in sorted(best.items()):
        old = labels.get(t)
        if old and (old["source"] == "manual" or old.get("reviewed")):
            continue
        if q is None:
            stats["unsure"] += 1
        else:
            stats["sure"] += 1
            stats["rms"].append(q)
        if not dry_run:
            p = label_path(clip, t)
            p.parent.mkdir(parents=True, exist_ok=True)
            tmp = p.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(to_label(clip, t, h, q, w, hgt), indent=1))
            tmp.replace(p)
    return stats


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--clip", help="only this clip (default: every clip with a seed)")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    clips = (
        [args.clip]
        if args.clip
        else sorted(p.name for p in (DATA / "labels").glob("*") if p.is_dir())
    )
    for clip in clips:
        s = autolabel_clip(clip, args.dry_run)
        rms = np.array(s["rms"]) if s["rms"] else np.array([np.nan])
        print(
            f"{clip}: {s['seeds']} seeds, {s['sure']} frames snapped to the image "
            f"(residual median {np.nanmedian(rms):.2f} px, p95 {np.nanpercentile(rms, 95):.2f} px), "
            f"{s['unsure']} unsure"
        )


if __name__ == "__main__":
    main()
