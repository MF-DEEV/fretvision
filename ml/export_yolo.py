"""Builds a YOLO pose dataset (data/yolo) from the labels.

Uses manual labels, auto labels snapped to the frets (quality set), propagated labels
that agree within REVIEW_PX, anything reviewed, and "empty" frames as negatives. The last VAL_FRACTION of every clip goes to val with
a gap before it, so near-identical neighbouring frames never sit on both sides.
"""

import argparse
import json
import os
import shutil
from collections import Counter
from pathlib import Path

import yaml

DATA = Path(__file__).parent / "data"
KEYPOINTS = 26
REVIEW_PX = 6.0
VAL_FRACTION = 0.15
GAP = 10  # 10 fps frames dropped before the val block
PAD = 0.04  # bbox padding, fraction of the neck size


def kind(label: dict) -> str | None:
    """'pos', 'neg' or None (not usable for training)."""
    if label.get("status") == "empty" and label.get("source") == "manual":
        return "neg"
    if label.get("status") != "labeled" or len(label.get("points", [])) != KEYPOINTS:
        return None
    if not any(p[2] > 0 for p in label["points"]):
        return "neg"  # neck fully outside the frame
    if label["source"] == "manual" or label.get("reviewed"):
        return "pos"
    q = label.get("quality")
    if q is None:
        return None
    if label["source"] == "auto":
        return "pos"  # residual of a confident snap to the frets
    return "pos" if q <= REVIEW_PX else None


def yolo_line(points: list, w: int, h: int) -> str | None:
    vis = [(x, y) for x, y, v in points if v > 0]
    if not vis:
        return None
    xs, ys = [p[0] for p in vis], [p[1] for p in vis]
    pad = PAD * max(max(xs) - min(xs), max(ys) - min(ys))
    x0, x1 = max(0.0, min(xs) - pad), min(float(w), max(xs) + pad)
    y0, y1 = max(0.0, min(ys) - pad), min(float(h), max(ys) + pad)
    box = f"{(x0 + x1) / 2 / w:.6f} {(y0 + y1) / 2 / h:.6f} {(x1 - x0) / w:.6f} {(y1 - y0) / h:.6f}"
    kps = " ".join(f"{x / w:.6f} {y / h:.6f} 2" if v > 0 else "0 0 0" for x, y, v in points)
    return f"0 {box} {kps}"


def neck_speeds(labels: dict[int, dict]) -> dict[int, float]:
    """t -> median keypoint speed (px/s) from the labels 0.1 s before and after."""
    out = {}
    for t in labels:
        a, b = labels.get(t - 1), labels.get(t + 1)
        if not a or not b or len(a["points"]) != KEYPOINTS or len(b["points"]) != KEYPOINTS:
            continue
        d = sorted(
            ((pa[0] - pb[0]) ** 2 + (pa[1] - pb[1]) ** 2) ** 0.5
            for pa, pb in zip(a["points"], b["points"])
        )
        out[t] = d[len(d) // 2] / 0.2
    return out


def split_of(t: int, count: int) -> str | None:
    boundary = int(count * (1 - VAL_FRACTION))
    if t >= boundary:
        return "val"
    if t >= boundary - GAP:
        return None
    return "train"


def build(
    out: Path,
    holdout: set[str] | None = None,
    train_stride: int = 1,
    only: set[str] | None = None,
    fast_px_s: float = 0.0,
) -> Counter:
    """holdout clips go whole into a test split, to measure generalisation.
    train_stride > 1 keeps every n-th training frame (neighbours are near-duplicates);
    fast_px_s > 0 keeps every training frame where the neck moves at least that fast."""
    holdout = holdout or set()
    if out.exists():
        shutil.rmtree(out)
    for s in ("train", "val", "test"):
        (out / "images" / s).mkdir(parents=True)
        (out / "labels" / s).mkdir(parents=True)
    stats: Counter = Counter()
    for manifest_path in sorted((DATA / "frames").glob("*/manifest.json")):
        m = json.loads(manifest_path.read_text())
        clip, count, w, h = m["clip"], m["count"], m["width"], m["height"]
        if only and clip not in only:
            continue
        clip_labels = {}
        for lp in sorted((DATA / "labels" / clip).glob("*.json")):
            label = json.loads(lp.read_text())
            clip_labels[label["t"]] = (lp, label)
        speeds = neck_speeds({t: lab for t, (_, lab) in clip_labels.items()}) if fast_px_s else {}
        for t in sorted(clip_labels):
            lp, label = clip_labels[t]
            k = kind(label)
            split = "test" if clip in holdout else split_of(label["t"], count)
            if k is None or split is None:
                stats["skipped"] += 1
                continue
            fast = speeds.get(label["t"], 0.0) >= fast_px_s > 0
            if split == "train" and label["t"] % train_stride and not fast:
                continue
            if split == "train" and fast and label["t"] % train_stride:
                stats["train_fast_extra"] += 1
            name = lp.stem
            img = DATA / "frames" / clip / f"{name}.jpg"
            if not img.exists():
                stats["missing_image"] += 1
                continue
            os.symlink(img.resolve(), out / "images" / split / f"{name}.jpg")
            line = yolo_line(label["points"], w, h) if k == "pos" else None
            (out / "labels" / split / f"{name}.txt").write_text(f"{line}\n" if line else "")
            stats[f"{split}_{k}"] += 1
    (out / "data.yaml").write_text(
        yaml.safe_dump(
            {
                "path": str(out.resolve()),
                "train": "images/train",
                "val": "images/val",
                **({"test": "images/test"} if holdout else {}),
                "kpt_shape": [KEYPOINTS, 3],
                # keypoints keep their meaning (fret, string side) when mirrored
                "flip_idx": list(range(KEYPOINTS)),
                "names": {0: "fretboard"},
            },
            sort_keys=False,
        )
    )
    return stats


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=DATA / "yolo")
    ap.add_argument("--holdout", nargs="*", default=[], help="clips kept whole for testing")
    ap.add_argument("--train-stride", type=int, default=1, help="keep every n-th train frame")
    ap.add_argument("--only", nargs="*", default=[], help="use just these clips")
    ap.add_argument(
        "--fast-px-s", type=float, default=0.0, help="keep all train frames this fast (px/s)"
    )
    args = ap.parse_args()
    stats = build(args.out, set(args.holdout), args.train_stride, set(args.only), args.fast_px_s)
    print(", ".join(f"{k}: {v}" for k, v in sorted(stats.items())) or "no labels")
    print(f"dataset: {args.out / 'data.yaml'}")


if __name__ == "__main__":
    main()
