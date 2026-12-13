"""Runs the network on every frame of a clip's 30 fps proxy, for the offline tracker replay.

scripts/track-replay.ts replays the browser tracker (src/vision/tracker.ts) over a clip
and asks for the network's guess only on the frames where it searches; this writes all
of them once: {"clip", "width", "height", "fps", "points": [26 x [x, y] or null per frame]}.
The network sees each frame letterboxed to a square, exactly like the browser.
"""

import argparse
import json
from pathlib import Path

import cv2

from evaluate import predict_points

ML = Path(__file__).parent
DATA = ML / "data"


def detect_clip(model, clip: str, imgsz: int, device: str) -> dict:
    cap = cv2.VideoCapture(str(DATA / "proxy" / f"{clip}.mp4"))
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS)
    points = []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        p = predict_points(model, frame, imgsz, device)
        points.append(None if p is None else [[round(x, 1), round(y, 1)] for x, y in p])
    cap.release()
    return {"clip": clip, "width": w, "height": h, "fps": fps, "points": points}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("weights", type=Path)
    ap.add_argument("clips", nargs="+")
    ap.add_argument("--imgsz", type=int, default=800)
    ap.add_argument("--device", default="mps")
    ap.add_argument("--out", type=Path, required=True, help="directory for <clip>.json")
    args = ap.parse_args()
    from ultralytics import YOLO

    model = YOLO(str(args.weights))
    args.out.mkdir(parents=True, exist_ok=True)
    for clip in args.clips:
        dst = args.out / f"{clip}.json"
        if dst.exists():
            continue
        res = detect_clip(model, clip, args.imgsz, args.device)
        tmp = dst.with_suffix(".tmp")
        tmp.write_text(json.dumps(res))
        tmp.replace(dst)
        found = sum(p is not None for p in res["points"])
        print(f"{clip}: {found}/{len(res['points'])} frames with a neck", flush=True)


if __name__ == "__main__":
    main()
