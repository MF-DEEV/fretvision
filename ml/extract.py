"""Turns raw iPhone clips into 1080p30 proxies and 10 fps JPEG frames.

data/raw/<clip>.MOV -> data/proxy/<clip>.mp4 + data/frames/<clip>/<clip>_t00000.jpg
Frame index t is in 10 fps units, so proxy frame = t * STEP.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

DATA = Path(__file__).parent / "data"
PROXY_FPS = 30
STEP = 3  # every 3rd proxy frame -> 10 fps
LONG_SIDE = 1920
VIDEO_EXT = {".mov", ".mp4", ".m4v"}


def run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def probe_size(path: Path) -> tuple[int, int]:
    out = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height",
            "-of",
            "csv=p=0",
            str(path),
        ],
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()
    w, h = (int(v) for v in out.split(",")[:2])
    return w, h


def make_proxy(src: Path, dst: Path) -> None:
    # ffmpeg applies the iPhone rotation flag, scale keeps the long side at 1920
    scale = f"scale='if(gt(iw,ih),{LONG_SIDE},-2)':'if(gt(iw,ih),-2,{LONG_SIDE})':flags=lanczos"
    tmp = dst.with_suffix(".tmp.mp4")
    run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(src),
            "-vf",
            f"{scale},fps={PROXY_FPS}",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "14",
            "-pix_fmt",
            "yuv420p",
            "-an",
            str(tmp),
        ]
    )
    tmp.rename(dst)


def extract_frames(proxy: Path, out_dir: Path, clip: str) -> int:
    out_dir.mkdir(parents=True, exist_ok=True)
    run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(proxy),
            "-vf",
            f"select=not(mod(n\\,{STEP}))",
            "-fps_mode",
            "vfr",
            "-q:v",
            "2",
            "-start_number",
            "0",
            str(out_dir / f"{clip}_t%05d.jpg"),
        ]
    )
    return len(list(out_dir.glob(f"{clip}_t*.jpg")))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--force", action="store_true", help="rebuild existing clips")
    args = ap.parse_args()

    clips = sorted(p for p in (DATA / "raw").glob("*") if p.suffix.lower() in VIDEO_EXT)
    if not clips:
        sys.exit(f"no clips in {DATA / 'raw'}")
    (DATA / "proxy").mkdir(parents=True, exist_ok=True)

    for src in clips:
        clip = src.stem
        proxy = DATA / "proxy" / f"{clip}.mp4"
        frames_dir = DATA / "frames" / clip
        manifest = frames_dir / "manifest.json"
        if manifest.exists() and not args.force:
            print(f"{clip}: already extracted")
            continue
        print(f"{clip}: proxy...", flush=True)
        make_proxy(src, proxy)
        print(f"{clip}: frames...", flush=True)
        count = extract_frames(proxy, frames_dir, clip)
        w, h = probe_size(proxy)
        manifest.write_text(
            json.dumps(
                {
                    "clip": clip,
                    "source": src.name,
                    "proxy_fps": PROXY_FPS,
                    "step": STEP,
                    "fps": PROXY_FPS / STEP,
                    "count": count,
                    "width": w,
                    "height": h,
                },
                indent=2,
            )
        )
        print(f"{clip}: {count} frames {w}x{h}")


if __name__ == "__main__":
    main()
