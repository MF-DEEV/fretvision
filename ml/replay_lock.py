"""Replays the tracker's search on evaluated clips: wrong locks vs time to lock.

evaluate.py --refine stores every frame's acquisition (lock, nut state, refined points,
right or wrong frets). Searching starts at every frame in turn and walks forward. A
candidate the nut confirms locks at once; an unconfirmed one locks only after `n`
consecutive acquisitions that agree with each other (the same fret assignment: median
point move below SLIDE_FRACTION of the smallest fret spacing, as tracker.ts accepts an
update). A failed acquisition, a frame the labels skip or the end of the clip breaks the
streak. n = 1 is the tracker without confirmation.
"""

import argparse
import json
from pathlib import Path

import numpy as np

SLIDE_FRACTION = 0.4  # tracker.ts
FRAME_RIGHT = 0.9  # evaluate.py


def t_of(frame: str) -> int:
    return int(frame.rsplit("_t", 1)[1])


def min_spacing(pts: np.ndarray) -> float:
    return float(np.min(np.linalg.norm(pts[2:] - pts[:-2], axis=1)))


def agree(a: np.ndarray, b: np.ndarray) -> bool:
    return float(np.median(np.linalg.norm(a - b, axis=1))) < SLIDE_FRACTION * min_spacing(a)


def load(paths: list[Path]) -> list[list[dict]]:
    """Per clip: frames in time order with the fields the replay needs."""
    clips = []
    for p in paths:
        recs = json.loads(p.read_text())["frames"]
        seq = []
        for r in sorted(recs, key=lambda r: t_of(r["frame"])):
            ok = bool(r.get("ref_ok")) and r.get("ref_points") is not None
            seq.append(
                {
                    "t": t_of(r["frame"]),
                    "ok": ok,
                    "nut": r.get("ref_nut"),
                    "pts": np.array(r["ref_points"]) if ok else None,
                    "right": bool(r.get("ref_right")) and np.mean(r["ref_right"]) >= FRAME_RIGHT,
                    "judge": r["visible"] > 0,
                }
            )
        clips.append(seq)
    return clips


def replay(seq: list[dict], n: int, step: int) -> list[tuple[int, bool] | None]:
    """For every start frame: (frames until the lock, lock on the right frets) or None."""
    out = []
    for s in range(len(seq)):
        pending, count, res = None, 0, None
        for i in range(s, len(seq)):
            f = seq[i]
            if i > s and f["t"] - seq[i - 1]["t"] != step:
                break  # a gap: the clip has frames here the labels skip
            if not f["ok"]:
                pending, count = None, 0
                continue
            if f["nut"] == "ok":
                res = (i - s + 1, f["right"])
                break
            if pending is not None and agree(pending, f["pts"]):
                count += 1
            else:
                count = 1
            pending = f["pts"]
            if count >= n:
                res = (i - s + 1, f["right"])
                break
        out.append(res if res is None or seq[s + res[0] - 1]["judge"] else None)
    return out


def summarize(clips: list[list[dict]], n: int, step: int) -> dict:
    res = [r for seq in clips for r in replay(seq, n, step)]
    starts = len(res)
    locks = [r for r in res if r is not None]
    wrong = sum(1 for r in locks if not r[1])
    frames = np.array([r[0] for r in locks]) if locks else np.array([0])
    return {
        "n": n,
        "starts": starts,
        "locked": len(locks) / starts if starts else 0.0,
        "wrong_of_locks": wrong / len(locks) if locks else 0.0,
        "frames_median": float(np.median(frames)),
        "frames_p90": float(np.percentile(frames, 90)),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("evals", nargs="+", type=Path, help="eval.json files with ref_points")
    ap.add_argument("--step", type=int, default=2, help="frame step of the evaluation (t units)")
    ap.add_argument("--max-n", type=int, default=5)
    args = ap.parse_args()
    clips = load(args.evals)
    for n in range(1, args.max_n + 1):
        s = summarize(clips, n, args.step)
        print(
            f"n={n}: locked {s['locked']:.3f} of {s['starts']} starts, "
            f"wrong {s['wrong_of_locks']:.4f} of locks, "
            f"frames to lock median {s['frames_median']:.0f} p90 {s['frames_p90']:.0f}"
        )


if __name__ == "__main__":
    main()
