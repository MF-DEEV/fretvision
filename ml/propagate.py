"""Spreads manual keyframe labels to the frames in between by tracking the fretboard.

Between two neighbouring manual keyframes A < B the fretboard plane is tracked forward
from A and backward from B with Lucas-Kanade optical flow on the 30 fps proxy. Every
10 fps frame in between gets a blend of both predictions, and the forward/backward
disagreement (px) is stored as its quality, so bad stretches show up for review.
"""

import argparse
import json
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

DATA = Path(__file__).parent / "data"
LABEL_VERSION = 1
KEYPOINTS = 26
TRACK_SCALE = 0.5  # track on half-res frames
EDGE_FRAMES = 20  # 10 fps frames to cover past the first/last keyframe (2 s)
MIN_TRACKS = 12
LK = {
    "winSize": (21, 21),
    "maxLevel": 3,
    "criteria": (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01),
}


def label_path(clip: str, t: int) -> Path:
    return DATA / "labels" / clip / f"{clip}_t{t:05d}.json"


def load_labels(clip: str) -> dict[int, dict]:
    out = {}
    for p in sorted((DATA / "labels" / clip).glob("*.json")):
        try:
            label = json.loads(p.read_text())
        except json.JSONDecodeError:
            continue
        out[label["t"]] = label
    return out


def neck_polygon(points: np.ndarray, grow: float = 1.06) -> np.ndarray:
    """Outline of the labeled neck (bass edge out, treble edge back), grown a little."""
    poly = np.concatenate([points[0::2], points[1::2][::-1]]).astype(np.float32)
    c = poly.mean(axis=0)
    return (c + (poly - c) * grow).astype(np.float32)


def feature_mask(shape: tuple[int, int], points: np.ndarray) -> np.ndarray:
    mask = np.zeros(shape, np.uint8)
    cv2.fillPoly(mask, [np.round(neck_polygon(points)).astype(np.int32)], 255)
    return mask


def detect(gray: np.ndarray, points: np.ndarray) -> np.ndarray | None:
    return cv2.goodFeaturesToTrack(
        gray,
        maxCorners=500,
        qualityLevel=0.005,
        minDistance=4,
        mask=feature_mask(gray.shape, points),
        blockSize=5,
    )


def apply_h(h: np.ndarray, pts: np.ndarray) -> np.ndarray:
    return cv2.perspectiveTransform(pts.reshape(-1, 1, 2).astype(np.float64), h).reshape(-1, 2)


def track(seq: list[np.ndarray], start: np.ndarray, scale: float = TRACK_SCALE):
    """Tracks the plane holding `start` (full-res points) through seq (frames at `scale`).

    Returns one (KEYPOINTS, 2) array per frame, or None once tracking is lost.
    """
    out: list[np.ndarray | None] = [start.astype(np.float64)]
    small = start * scale
    feats = detect(seq[0], small)
    if feats is None or len(feats) < MIN_TRACKS:
        return out + [None] * (len(seq) - 1)
    anchor = feats.astype(np.float32)  # positions in the chain reference frame
    cur = anchor.copy()
    seeded = len(anchor)
    h_chain = np.eye(3)  # keyframe -> chain reference frame
    prev = seq[0]
    for img in seq[1:]:
        nxt, st, _ = cv2.calcOpticalFlowPyrLK(prev, img, cur, None, **LK)
        back, st2, _ = cv2.calcOpticalFlowPyrLK(img, prev, nxt, None, **LK)
        fb = np.linalg.norm((cur - back).reshape(-1, 2), axis=1)
        ok = (st.ravel() == 1) & (st2.ravel() == 1) & (fb < 0.5)
        anchor, nxt = anchor[ok], nxt[ok]
        if len(anchor) < MIN_TRACKS:
            break
        h, inl = cv2.findHomography(anchor, nxt, cv2.RANSAC, 1.0)
        if h is None or int(inl.sum()) < MIN_TRACKS:
            break
        h_total = h @ h_chain
        pts_small = apply_h(h_total, small)
        out.append(pts_small / scale)
        keep = inl.ravel().astype(bool)
        anchor, cur, prev = anchor[keep], nxt[keep], img
        if len(cur) < 0.5 * seeded:  # re-seed on the current frame
            fresh = detect(img, pts_small)
            if fresh is None or len(fresh) < MIN_TRACKS:
                continue
            anchor = fresh.astype(np.float32)
            cur = anchor.copy()
            seeded = len(anchor)
            h_chain = h_total
    return out + [None] * (len(seq) - len(out))


@dataclass
class Job:
    kind: str  # "between", "before" (backward from b), "after" (forward from a)
    a: int  # first proxy frame
    b: int  # last proxy frame
    start: np.ndarray | None = None  # label points at a
    end: np.ndarray | None = None  # label points at b


def label_xy(label: dict) -> np.ndarray:
    return np.array([[p[0], p[1]] for p in label["points"]], np.float64)


def plan_jobs(labels: dict[int, dict], count: int, step: int) -> list[Job]:
    """Jobs between neighbouring manual keyframes, plus short stretches at the ends."""
    anchors = sorted(
        (t, lab)
        for t, lab in labels.items()
        if lab["source"] == "manual" and lab["status"] in ("labeled", "empty")
    )
    jobs: list[Job] = []
    last_frame = (count - 1) * step
    for i, (t, lab) in enumerate(anchors):
        if lab["status"] != "labeled":
            continue
        pts = label_xy(lab)
        prev = anchors[i - 1] if i > 0 else None
        nxt = anchors[i + 1] if i + 1 < len(anchors) else None
        if nxt and nxt[1]["status"] == "labeled":
            jobs.append(Job("between", t * step, nxt[0] * step, pts, label_xy(nxt[1])))
        else:
            stop = nxt[0] - 1 if nxt else count - 1
            jobs.append(Job("after", t * step, min(stop, t + EDGE_FRAMES) * step, start=pts))
        if not prev or prev[1]["status"] != "labeled":
            first = prev[0] + 1 if prev else 0
            jobs.append(Job("before", max(first, t - EDGE_FRAMES) * step, t * step, end=pts))
    return [j for j in jobs if j.b > j.a and j.b <= last_frame]


def run_job(
    job: Job, frames: list[np.ndarray], scale: float = TRACK_SCALE
) -> dict[int, tuple[np.ndarray, float | None]]:
    """Predictions per proxy frame index for one job."""
    n = len(frames)
    fwd = track(frames, job.start, scale) if job.start is not None else [None] * n
    bwd = track(frames[::-1], job.end, scale)[::-1] if job.end is not None else [None] * n
    out = {}
    for i in range(1, n - 1) if job.kind == "between" else range(n):
        f, b = fwd[i], bwd[i]
        if f is not None and b is not None:
            w = i / (n - 1)
            pts = (1 - w) * f + w * b
            quality = float(np.max(np.linalg.norm(f - b, axis=1)))
        elif f is not None or b is not None:
            pts, quality = (f if f is not None else b), None
        else:
            continue
        out[job.a + i] = (pts, quality)
    return out


def to_label(clip: str, t: int, pts: np.ndarray, quality, w: int, h: int) -> dict:
    points = [
        [round(float(x), 2), round(float(y), 2), 2 if 0 <= x < w and 0 <= y < h else 0]
        for x, y in pts
    ]
    return {
        "version": LABEL_VERSION,
        "clip": clip,
        "t": t,
        "width": w,
        "height": h,
        "status": "labeled",
        "source": "propagated",
        "pins": [],
        "points": points,
        "quality": None if quality is None else round(quality, 2),
        "reviewed": False,
    }


def propagate_clip(clip: str, dry_run: bool = False) -> dict:
    manifest = json.loads((DATA / "frames" / clip / "manifest.json").read_text())
    step, count = manifest["step"], manifest["count"]
    w, h = manifest["width"], manifest["height"]
    labels = load_labels(clip)
    jobs = sorted(plan_jobs(labels, count, step), key=lambda j: j.a)
    stats = {"clip": clip, "jobs": len(jobs), "written": 0, "review": 0, "qualities": []}
    if not jobs:
        return stats

    cap = cv2.VideoCapture(str(DATA / "proxy" / f"{clip}.mp4"))
    buf: dict[int, np.ndarray] = {}
    next_read = 0
    for job in jobs:
        for k in [k for k in buf if k < job.a]:
            del buf[k]
        if next_read > job.a and job.a not in buf:  # jobs overlap backwards, reopen
            cap.release()
            cap = cv2.VideoCapture(str(DATA / "proxy" / f"{clip}.mp4"))
            next_read, buf = 0, {}
        while next_read <= job.b:
            ok, frame = cap.read()
            if not ok:
                break
            if next_read >= job.a:
                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                buf[next_read] = cv2.resize(
                    gray, None, fx=TRACK_SCALE, fy=TRACK_SCALE, interpolation=cv2.INTER_AREA
                )
            next_read += 1
        frames = [buf[k] for k in range(job.a, job.b + 1) if k in buf]
        if len(frames) != job.b - job.a + 1:
            continue
        for idx, (pts, quality) in run_job(job, frames).items():
            if idx % step:
                continue
            t = idx // step
            old = labels.get(t)
            if old and (old["source"] == "manual" or old.get("reviewed")):
                continue
            label = to_label(clip, t, pts, quality, w, h)
            stats["written"] += 1
            if quality is None or quality > 6:
                stats["review"] += 1
            if quality is not None:
                stats["qualities"].append(quality)
            if not dry_run:
                p = label_path(clip, t)
                p.parent.mkdir(parents=True, exist_ok=True)
                tmp = p.with_suffix(".json.tmp")
                tmp.write_text(json.dumps(label, indent=1))
                tmp.replace(p)
    cap.release()
    return stats


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--clip", help="only this clip (default: all with labels)")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    clips = (
        [args.clip]
        if args.clip
        else sorted(p.name for p in (DATA / "labels").glob("*") if p.is_dir())
    )
    for clip in clips:
        s = propagate_clip(clip, args.dry_run)
        q = np.array(s["qualities"]) if s["qualities"] else None
        qtxt = (
            f", disagreement median {np.median(q):.1f} px, p90 {np.percentile(q, 90):.1f} px"
            if q is not None
            else ""
        )
        print(
            f"{clip}: {s['jobs']} segments, {s['written']} frames labeled, "
            f"{s['review']} to review{qtxt}"
        )


if __name__ == "__main__":
    main()
