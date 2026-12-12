"""Measures a trained model in pixels on full-resolution frames.

mAP says little about whether a dot lands on the right fret, so this reports the
keypoint error against the labels (px at 1920x1080) and how often a point is closer
to its own fret than to the neighbouring one ("right fret").

With --refine it also runs the app's acquisition (network guess -> homography ->
refine.acquire, as in src/vision/tracker.ts) on every frame and reports how often that
locks, how often a lock sits on the right frets and how often on wrong ones. The
network sees the frame letterboxed to a square, exactly like the browser.
"""

import argparse
import json
import multiprocessing as mp
import time
from pathlib import Path

import cv2
import numpy as np

ML = Path(__file__).parent
DATA = ML / "data"
FRAME_RIGHT = 0.9  # share of visible points on their own fret for a frame to count as right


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


def letterbox(img: np.ndarray, size: int) -> tuple[np.ndarray, float, float, float]:
    """Square canvas with grey padding, centred like the browser's decode.letterbox."""
    h, w = img.shape[:2]
    s = min(size / w, size / h)
    nw, nh = round(w * s), round(h * s)
    px, py = (size - w * s) / 2, (size - h * s) / 2
    canvas = np.full((size, size, 3), 114, np.uint8)
    x0, y0 = round(px), round(py)
    canvas[y0 : y0 + nh, x0 : x0 + nw] = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_LINEAR)
    return canvas, s, px, py


def predict_points(model, img: np.ndarray, imgsz: int, device: str = "mps") -> np.ndarray | None:
    """The best detection's 26 points in camera pixels, or None."""
    canvas, s, px, py = letterbox(img, imgsz)
    res = model.predict(canvas, imgsz=imgsz, conf=0.25, verbose=False, device=device)[0]
    if res.keypoints is None or len(res.keypoints) == 0:
        return None
    k = res.keypoints.xy[int(res.boxes.conf.argmax())].cpu().numpy().astype(float)
    return np.stack([(k[:, 0] - px) / s, (k[:, 1] - py) / s], axis=1)


def point_stats(pred: np.ndarray, truth: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Errors and right-fret flags of the visible label points."""
    vis = truth[:, 2] > 0
    e = np.linalg.norm(pred - truth[:, :2], axis=1)
    return e[vis], (e < 0.5 * fret_spacing(truth))[vis]


def refine_frame(job: tuple) -> dict:
    """Acquisition on one frame (runs in a worker process)."""
    import refine as rf

    img_path, pred, truth = job
    img = cv2.imread(str(img_path))
    out: dict = {}
    ht = rf.h_from_points(truth[:, :2])
    out["nut_truth"] = rf.nut_state(img, ht) if ht is not None else "hidden"
    hg = rf.h_from_points(pred) if pred is not None else None
    if hg is None:
        out.update(ok=False, err=None, right=None, nut=None)
        return out
    try:
        r = rf.acquire(img, hg)
    except cv2.error:  # degenerate guess (e.g. all points collapsed)
        out.update(ok=False, err=None, right=None, nut=None)
        return out
    e, right = point_stats(r.points, truth)
    out.update(
        ok=bool(r.ok),
        nut=r.nut,
        err=e.tolist(),
        right=right.tolist(),
        points=np.round(r.points, 1).tolist(),  # for replaying the tracker offline
    )
    return out


def _init_worker() -> None:
    cv2.setNumThreads(1)


def frames(weights: Path, items: list, imgsz: int, refine: bool, procs: int) -> list[dict]:
    """Per-frame records: network points and stats, then (optionally) acquisition."""
    from ultralytics import YOLO

    model = YOLO(str(weights))
    recs, jobs, times = [], [], []
    for img_path, truth in items:
        img = cv2.imread(str(img_path))
        t0 = time.perf_counter()
        pred = predict_points(model, img, imgsz)
        times.append(time.perf_counter() - t0)
        rec = {"frame": img_path.stem, "visible": int((truth[:, 2] > 0).sum())}
        if pred is None:
            rec.update(net_err=None, net_right=None)
        else:
            e, right = point_stats(pred, truth)
            rec.update(net_err=e.tolist(), net_right=right.tolist())
        recs.append(rec)
        jobs.append((img_path, pred, truth))
    if refine:
        ctx = mp.get_context("spawn")
        with ctx.Pool(procs, initializer=_init_worker) as pool:
            for rec, r in zip(recs, pool.imap(refine_frame, jobs, chunksize=4)):
                rec.update({f"ref_{k}": v for k, v in r.items()})
    for rec in recs:
        rec["ms"] = None
    if recs:
        recs[0]["ms"] = 1000 * float(np.median(times[1:] if len(times) > 1 else times))
    return recs


def _frame_right(right: list | None) -> bool:
    return bool(right) and float(np.mean(right)) >= FRAME_RIGHT


def summarize(recs: list[dict]) -> dict:
    recs = [r for r in recs if r["visible"] > 0]
    n = len(recs)
    out: dict = {"frames": n}
    if not n:
        return out
    net_e = np.concatenate([r["net_err"] for r in recs if r["net_err"]] or [np.array([])])
    net_r = np.concatenate([r["net_right"] for r in recs if r["net_right"]] or [np.array([])])
    out.update(
        missed=sum(r["net_err"] is None for r in recs),
        err_mean_px=float(net_e.mean()) if len(net_e) else None,
        err_median_px=float(np.median(net_e)) if len(net_e) else None,
        err_p95_px=float(np.percentile(net_e, 95)) if len(net_e) else None,
        right_fret=float(net_r.mean()) if len(net_r) else None,
        net_frame_right=float(np.mean([_frame_right(r["net_right"]) for r in recs])),
    )
    ms = [r["ms"] for r in recs if r.get("ms")]
    if ms:
        out["ms_per_frame"] = ms[0]
    if "ref_ok" in recs[0]:
        ok = np.array([r["ref_ok"] for r in recs])
        right = np.array([_frame_right(r["ref_right"]) for r in recs])
        locked = [r for r in recs if r["ref_ok"]]
        lock_e = np.concatenate([r["ref_err"] for r in locked] or [np.array([])])
        # every frame's acquisition output, locked or not, point by point (like right_fret)
        all_r = np.concatenate([r["ref_right"] for r in recs if r["ref_right"]] or [np.array([])])
        nut_vis = np.array([r["ref_nut_truth"] == "ok" for r in recs])
        out.update(
            ref_lock=float(ok.mean()),
            ref_right=float((ok & right).mean()),  # locked on the right frets
            ref_wrong=float((ok & ~right).mean()),  # locked, but on wrong frets
            ref_right_kp=float(all_r.mean()) if len(all_r) else None,
            ref_err_mean_px=float(lock_e.mean()) if len(lock_e) else None,
            ref_err_median_px=float(np.median(lock_e)) if len(lock_e) else None,
            nut_visible_share=float(nut_vis.mean()),
            ref_right_nut_visible=float((ok & right)[nut_vis].mean()) if nut_vis.any() else None,
            ref_right_nut_hidden=float((ok & right)[~nut_vis].mean()) if (~nut_vis).any() else None,
        )
    return out


def evaluate(
    weights: Path,
    split_dir: Path,
    imgsz: int,
    limit: int | None = None,
    refine: bool = False,
    procs: int = 4,
    stride: int = 1,
) -> tuple[dict, list[dict]]:
    items = load_split(split_dir)[::stride]
    if limit:
        items = items[:: max(1, len(items) // limit)]
    recs = frames(weights, items, imgsz, refine, procs)
    return summarize(recs), recs


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("weights", type=Path)
    ap.add_argument("--split", type=Path, default=DATA / "yolo_holdout" / "images" / "test")
    ap.add_argument("--imgsz", type=int, default=960)
    ap.add_argument("--limit", type=int, default=None, help="evaluate about this many frames")
    ap.add_argument("--stride", type=int, default=1, help="every n-th frame")
    ap.add_argument("--refine", action="store_true", help="also run refine.acquire per frame")
    ap.add_argument("--procs", type=int, default=4, help="worker processes for --refine")
    ap.add_argument("--json", type=Path, help="write the summary and per-frame records here")
    args = ap.parse_args()
    summary, recs = evaluate(
        args.weights, args.split, args.imgsz, args.limit, args.refine, args.procs, args.stride
    )
    if args.json:
        args.json.write_text(json.dumps({"summary": summary, "frames": recs}))
    print(
        json.dumps(
            {k: round(v, 4) if isinstance(v, float) else v for k, v in summary.items()}, indent=1
        )
    )


if __name__ == "__main__":
    main()
