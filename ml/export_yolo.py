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
) -> Counter:
    """holdout clips go whole into a test split, to measure generalisation.
    train_stride > 1 keeps every n-th training frame (neighbours are near-duplicates)."""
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
        for lp in sorted((DATA / "labels" / clip).glob("*.json")):
            label = json.loads(lp.read_text())
            k = kind(label)
            split = "test" if clip in holdout else split_of(label["t"], count)
            if k is None or split is None:
                stats["skipped"] += 1
                continue
            if split == "train" and label["t"] % train_stride:
                continue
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
    args = ap.parse_args()
    stats = build(args.out, set(args.holdout), args.train_stride, set(args.only))
    print(", ".join(f"{k}: {v}" for k, v in sorted(stats.items())) or "no labels")
    print(f"dataset: {args.out / 'data.yaml'}")


if __name__ == "__main__":
    main()
