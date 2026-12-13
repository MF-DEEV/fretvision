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
    # base geometry plus what really differs between recordings (augment.FretAug):
    # the fretting hand over the frets, motion blur, white balance, exposure, noise
    "real": {"degrees": 10.0, "translate": 0.1, "scale": 0.4},
    # base geometry plus motion blur only (augment.BlurAug)
    "motion": {"degrees": 10.0, "translate": 0.1, "scale": 0.4},
}


def train(
    data: Path,
    model: str = "yolo26s-pose.pt",
    imgsz: int = 960,
    epochs: int = 80,
    batch: int = 16,
    name: str | None = None,
    project: Path = ML / "runs",
    aug: str = "base",
    cos_lr: bool = False,
    close_mosaic: int = 10,
    val: bool = True,
    cache: bool | str = False,
    fraction: float = 1.0,
) -> Path:
    """Returns the run directory (weights in weights/best.pt and last.pt)."""
    if aug in ("real", "motion"):
        import augment

        augment.install(blur_only=aug == "motion")
    yolo = YOLO(model)  # the pose head is rebuilt for 26 keypoints, the rest transfers
    yolo.train(
        data=str(data),
        imgsz=imgsz,
        epochs=epochs,
        batch=batch,
        device="mps",
        workers=8,
        project=str(Path(project).resolve()),
        name=name or f"{Path(model).stem}-{imgsz}",
        exist_ok=True,
        patience=20,
        fraction=fraction,
        **AUG[aug],
        fliplr=0.5,  # flip_idx keeps each point's meaning (fret, string side)
        mosaic=1.0,
        close_mosaic=close_mosaic,
        cos_lr=cos_lr,
        val=val,
        cache=cache,
        plots=val,
        seed=0,
        deterministic=False,
    )
    return Path(yolo.trainer.save_dir)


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
        choices=list(AUG),
        default="base",
        help="strong: wide angles, scales and perspective (did not help on a held-out clip); "
        "real: base + hand occlusion, motion blur, white balance, noise; motion: base + blur",
    )
    ap.add_argument("--cos-lr", action="store_true")
    ap.add_argument("--close-mosaic", type=int, default=10, help="last epochs without mosaic")
    ap.add_argument("--no-val", action="store_true", help="validate only after the last epoch")
    ap.add_argument("--cache", action="store_true", help="keep resized images in RAM")
    ap.add_argument(
        "--fraction", type=float, default=1.0, help="share of train set, for smoke runs"
    )
    args = ap.parse_args()
    train(
        args.data,
        model=args.model,
        imgsz=args.imgsz,
        epochs=args.epochs,
        batch=args.batch,
        name=args.name,
        aug=args.aug,
        cos_lr=args.cos_lr,
        close_mosaic=args.close_mosaic,
        val=not args.no_val,
        cache="ram" if args.cache else False,
        fraction=args.fraction,
    )


if __name__ == "__main__":
    main()
