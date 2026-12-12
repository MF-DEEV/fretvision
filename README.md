# fretvision

Point a camera at a classical guitar and the app finds the fretboard, tracks it as the guitar moves, and draws finger positions for the song you are learning on top of the live, mirrored image.

Work in progress. Plan and progress: [PLAN.md](PLAN.md).

## Run

```sh
bun install
bun run dev
```

`bun run check` runs typecheck, lint, format check, tests and build.

## Training data

```sh
cd ml && uv sync
uv run python extract.py      # clips in ml/data/raw -> 1080p30 proxies + 10 fps frames
bun run label                 # labeling tool (from the repo root)
uv run python propagate.py    # track the neck between labeled keyframes
uv run python export_yolo.py  # YOLO pose dataset in ml/data/yolo
uv run pytest                 # tracking and export tests
```
