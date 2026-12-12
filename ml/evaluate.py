"""Measures a trained model in pixels on full-resolution frames.

mAP says little about whether a dot lands on the right fret, so this reports the
keypoint error against the labels (px at 1920x1080) and how often a point is closer
to its own fret than to the neighbouring one ("right fret").
"""

import argparse
import json
import time
from pathlib import Path

import cv2
import numpy as np
from ultralytics import YOLO

ML = Path(__file__).parent
DATA = ML / "data"


def load_split(split_dir: Path) -> list[tuple[Path, np.ndarray]]:
    """Image path and (26, 3) label points in pixels for every positive example."""
    out = []
    for img in sorted((split_dir).glob("*.jpg")):
        name = img.stem
        clip = name.rsplit("_t", 1)[0]
        label = json.loads((DATA / "labels" / clip / f"{name}.json").read_text())
        if label["status"] == "labeled" and len(label["points"]) == 26:
            out.append((img, np.array(label["points"], float)))
    return out


def fret_spacing(points: np.ndarray) -> np.ndarray:
    """Per keypoint: distance to the neighbouring fret's point on the same edge."""
    xy = points[:, :2]
    sp = np.empty(26)
    for i in range(26):
        nbrs = [j for j in (i - 2, i + 2) if 0 <= j < 26]
        sp[i] = min(np.linalg.norm(xy[i] - xy[j]) for j in nbrs)
    return sp


def evaluate(weights: Path, split_dir: Path, imgsz: int, limit: int | None = None) -> dict:
    model = YOLO(str(weights))
    items = load_split(split_dir)
    if limit:
        items = items[:: max(1, len(items) // limit)]
    errs, right, missed, times = [], [], 0, []
    for img_path, truth in items:
        img = cv2.imread(str(img_path))
        t0 = time.perf_counter()
        res = model.predict(img, imgsz=imgsz, conf=0.25, verbose=False, device="mps")[0]
        times.append(time.perf_counter() - t0)
        if res.keypoints is None or len(res.keypoints) == 0:
            missed += 1
            continue
        best = int(res.boxes.conf.argmax())
        pred = res.keypoints.xy[best].cpu().numpy()
        vis = truth[:, 2] > 0
        e = np.linalg.norm(pred - truth[:, :2], axis=1)
        sp = fret_spacing(truth)
        errs.extend(e[vis])
        right.extend((e < 0.5 * sp)[vis])
    errs = np.array(errs)
    return {
        "frames": len(items),
        "missed": missed,
        "err_mean_px": float(errs.mean()) if len(errs) else None,
        "err_median_px": float(np.median(errs)) if len(errs) else None,
        "err_p95_px": float(np.percentile(errs, 95)) if len(errs) else None,
        "pck_3px": float((errs < 3).mean()) if len(errs) else None,
        "pck_5px": float((errs < 5).mean()) if len(errs) else None,
        "right_fret": float(np.mean(right)) if right else None,
        "ms_per_frame": 1000 * float(np.median(times[1:] if len(times) > 1 else times)),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("weights", type=Path)
    ap.add_argument("--split", type=Path, default=DATA / "yolo_holdout" / "images" / "test")
    ap.add_argument("--imgsz", type=int, default=960)
    ap.add_argument("--limit", type=int, default=None, help="evaluate about this many frames")
    args = ap.parse_args()
    r = evaluate(args.weights, args.split, args.imgsz, args.limit)
    print(
        json.dumps({k: round(v, 3) if isinstance(v, float) else v for k, v in r.items()}, indent=1)
    )


if __name__ == "__main__":
    main()
