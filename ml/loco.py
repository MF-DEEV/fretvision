"""Leave-one-clip-out: trains one model per clip without that clip and tests on it.

A single held-out clip says little (one camera view), so every clip takes a turn as
the unseen view. Each fold's evaluation (network alone and network + refine.acquire,
see evaluate.py) runs in a background process while the next fold trains. Results go
to runs/loco-<name>/<clip>/eval.json and runs/loco-<name>/summary.json; --table prints
every finished config side by side.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

ML = Path(__file__).parent
DATA = ML / "data"
RUNS = ML / "runs"
CLIPS = ["IMG_4308", "IMG_4309", "IMG_4310", "IMG_4311", "IMG_4312", "IMG_4313"]
KEYS = [
    "right_fret",
    "err_median_px",
    "ref_right",
    "ref_wrong",
    "ref_lock",
    "ref_right_kp",
    "ref_err_median_px",
    "ref_right_nut_visible",
    "ref_right_nut_hidden",
]


def fold_data(clip: str, stride: int, fast_px_s: float = 0.0) -> Path:
    import export_yolo

    fast = f"_f{fast_px_s:g}" if fast_px_s else ""
    out = DATA / f"yolo_v2_loco_{clip.removeprefix('IMG_')}_s{stride}{fast}"
    if not (out / "data.yaml").exists():
        export_yolo.build(out, holdout={clip}, train_stride=stride, fast_px_s=fast_px_s)
    return out


def summarize(run: Path) -> dict:
    folds = {}
    for ev in sorted(run.glob("*/eval.json")):
        folds[ev.parent.name] = json.loads(ev.read_text())["summary"]
    out: dict = {"folds": folds}
    for k in KEYS:
        vals = {c: s[k] for c, s in folds.items() if s.get(k) is not None}
        if not vals:
            continue
        worst = (max if k in ("ref_wrong",) or k.startswith("err") or "err_" in k else min)(
            vals, key=vals.get
        )
        out[k] = {
            "mean": float(np.mean(list(vals.values()))),
            "worst": vals[worst],
            "worst_clip": worst,
        }
    (run / "summary.json").write_text(json.dumps(out, indent=1))
    return out


def table(names: list[str] | None = None) -> None:
    runs = (
        sorted(p for p in RUNS.glob("loco-*") if p.is_dir())
        if not names
        else [RUNS / f"loco-{n}" for n in names]
    )
    cols = [
        "right_fret",
        "ref_right",
        "ref_wrong",
        "ref_lock",
        "err_median_px",
        "ref_right_nut_hidden",
    ]
    print(f"{'config':28s} folds " + " ".join(f"{c:>22s}" for c in cols))
    for run in runs:
        s = summarize(run)
        cells = []
        for c in cols:
            v = s.get(c)
            cells.append(f"{v['mean']:.3f} / {v['worst']:.3f}" if v else "-")
        print(f"{run.name[5:]:28s} {len(s['folds']):5d} " + " ".join(f"{x:>22s}" for x in cells))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--name", help="config name (runs/loco-<name>)")
    ap.add_argument("--folds", nargs="*", default=CLIPS, choices=CLIPS)
    ap.add_argument("--stride", type=int, default=6, help="train frame stride per fold")
    ap.add_argument(
        "--fast-px-s", type=float, default=0.0, help="also keep every train frame this fast"
    )
    ap.add_argument("--model", default="yolo26s-pose.pt")
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--epochs", type=int, default=15)
    ap.add_argument("--close-mosaic", type=int, default=4)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--aug", default="base")
    ap.add_argument("--cos-lr", action="store_true")
    ap.add_argument("--eval-stride", type=int, default=1, help="every n-th test frame")
    ap.add_argument("--procs", type=int, default=3, help="refine workers per evaluation")
    ap.add_argument("--table", nargs="*", help="print finished configs (all when empty)")
    args = ap.parse_args()
    if args.table is not None:
        table(args.table)
        return

    import train

    run = RUNS / f"loco-{args.name}"
    run.mkdir(parents=True, exist_ok=True)
    (run / "config.json").write_text(json.dumps(vars(args), indent=1))
    evals = []
    for clip in args.folds:
        fold = run / clip
        weights = fold / "weights" / "last.pt"
        if not weights.exists():
            data = fold_data(clip, args.stride, args.fast_px_s)
            train.train(
                data / "data.yaml",
                model=args.model,
                imgsz=args.imgsz,
                epochs=args.epochs,
                batch=args.batch,
                name=clip,
                project=run,
                aug=args.aug,
                cos_lr=args.cos_lr,
                close_mosaic=args.close_mosaic,
                val=False,
                cache="ram",
            )
        if (fold / "eval.json").exists():
            continue
        test = fold_data(clip, args.stride, args.fast_px_s) / "images" / "test"
        # the child keeps its own handle to the log
        with open(fold / "eval.log", "w") as log:
            evals.append(
                subprocess.Popen(
                    [
                        sys.executable,
                        str(ML / "evaluate.py"),
                        str(weights),
                        "--split",
                        str(test),
                        "--imgsz",
                        str(args.imgsz),
                        "--refine",
                        "--procs",
                        str(args.procs),
                        "--stride",
                        str(args.eval_stride),
                        "--json",
                        str(fold / "eval.json"),
                    ],
                    cwd=ML,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                )
            )
    for p in evals:
        p.wait()
    s = summarize(run)
    print(json.dumps({k: v for k, v in s.items() if k != "folds"}, indent=1))


if __name__ == "__main__":
    main()
