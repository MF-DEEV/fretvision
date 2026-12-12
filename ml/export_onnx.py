"""Exports trained weights to ONNX for the browser and checks the export against PyTorch.

Writes public/models/fretboard.onnx and fretboard.json (input size, layout) for the app.
"""

import argparse
import json
import shutil
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ortrt
from ultralytics import YOLO

ML = Path(__file__).parent
PUBLIC = ML.parent / "public" / "models"
KEYPOINTS = 26


def letterbox(img: np.ndarray, size: int) -> tuple[np.ndarray, float, float, float]:
    h, w = img.shape[:2]
    s = min(size / w, size / h)
    nw, nh = round(w * s), round(h * s)
    px, py = (size - w * s) / 2, (size - h * s) / 2
    canvas = np.full((size, size, 3), 114, np.uint8)
    x0, y0 = round(px), round(py)
    canvas[y0 : y0 + nh, x0 : x0 + nw] = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_LINEAR)
    return canvas, s, px, py


def onnx_points(path: Path, img: np.ndarray, size: int, layout: str) -> np.ndarray:
    """Runs the exported model the way the browser does and returns camera-pixel points."""
    canvas, s, px, py = letterbox(img, size)
    x = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32).transpose(2, 0, 1)[None] / 255
    sess = ortrt.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    out = sess.run(None, {sess.get_inputs()[0].name: x})[0]
    if layout == "end2end":
        row = out[0][out[0][:, 4].argmax()]
        k = row[6:].reshape(KEYPOINTS, 3)
    else:
        col = out[0][:, out[0][4].argmax()]
        k = col[5:].reshape(KEYPOINTS, 3)
    return np.stack([(k[:, 0] - px) / s, (k[:, 1] - py) / s], axis=1)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("weights", type=Path)
    ap.add_argument("--imgsz", type=int, default=960)
    ap.add_argument("--check", type=Path, help="a frame to compare PyTorch and ONNX outputs on")
    args = ap.parse_args()

    model = YOLO(str(args.weights))
    onnx_path = Path(model.export(format="onnx", imgsz=args.imgsz, simplify=True, dynamic=False))
    sess = ortrt.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    shape = sess.get_outputs()[0].shape
    layout = "end2end" if shape[-1] == 6 + KEYPOINTS * 3 else "raw"
    print(f"onnx output {shape} -> layout {layout}")

    if args.check:
        img = cv2.imread(str(args.check))
        ref = model.predict(img, imgsz=args.imgsz, verbose=False, device="cpu")[0]
        ref_pts = ref.keypoints.xy[int(ref.boxes.conf.argmax())].numpy()
        got = onnx_points(onnx_path, img, args.imgsz, layout)
        diff = np.linalg.norm(got - ref_pts, axis=1)
        print(
            f"ONNX vs PyTorch on {args.check.name}: max {diff.max():.2f} px, mean {diff.mean():.2f} px"
        )

    PUBLIC.mkdir(parents=True, exist_ok=True)
    shutil.copy(onnx_path, PUBLIC / "fretboard.onnx")
    (PUBLIC / "fretboard.json").write_text(
        json.dumps({"imgsz": args.imgsz, "keypoints": KEYPOINTS, "layout": layout}, indent=1)
    )
    size_mb = (PUBLIC / "fretboard.onnx").stat().st_size / 1e6
    print(f"wrote {PUBLIC / 'fretboard.onnx'} ({size_mb:.1f} MB)")


if __name__ == "__main__":
    main()
