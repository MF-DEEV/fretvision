"""Trains the fretboard keypoint model (26 points: nut + frets 1-12, both edges)."""

import argparse
from pathlib import Path

from ultralytics import YOLO

ML = Path(__file__).parent

# base was enough for frames like the training ones but not for a new framing (closer,
# steeper neck: 34 px error on a held-out clip), so strong covers those setups
AUG = {
    "base": {"degrees": 10.0, "translate": 0.1, "scale": 0.4},
    "strong": {
        "degrees": 30.0,
        "translate": 0.15,
        "scale": 0.6,
        "shear": 5.0,
        "perspective": 0.0005,
        "hsv_v": 0.5,
    },
}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--model", default="yolo26s-pose.pt", help="pretrained COCO pose weights")
    ap.add_argument("--data", type=Path, default=ML / "data" / "yolo" / "data.yaml")
    ap.add_argument("--imgsz", type=int, default=960)
    ap.add_argument("--epochs", type=int, default=80)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--name", default=None)
    ap.add_argument(
        "--aug",
        choices=["base", "strong"],
        default="strong",
        help="strong: wide angles, scales and perspective, so new camera setups generalise",
    )
    ap.add_argument(
        "--fraction", type=float, default=1.0, help="share of train set, for smoke runs"
    )
    args = ap.parse_args()

    model = YOLO(args.model)  # the pose head is rebuilt for 26 keypoints, the rest transfers
    model.train(
        data=str(args.data),
        imgsz=args.imgsz,
        epochs=args.epochs,
        batch=args.batch,
        device="mps",
        workers=8,
        project=str(ML / "runs"),
        name=args.name or f"{Path(args.model).stem}-{args.imgsz}",
        exist_ok=True,
        patience=20,
        fraction=args.fraction,
        **AUG[args.aug],
        fliplr=0.5,  # flip_idx keeps each point's meaning (fret, string side)
        mosaic=1.0,
        close_mosaic=10,
        plots=True,
        seed=0,
        deterministic=False,
    )


if __name__ == "__main__":
    main()
