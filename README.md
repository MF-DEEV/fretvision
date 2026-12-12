# fretvision

Point a camera at a classical guitar and the app finds the fretboard, tracks it as the guitar moves, and draws finger positions for the song you are learning on top of the live, mirrored image.

Work in progress. Plan and progress: [PLAN.md](PLAN.md).

## Run

```sh
bun install
bun run dev
```

`bun run check` runs typecheck, lint, format check, tests and build.

Models live in `public/models/` (not in git): the fretboard model comes from the training below, the MediaPipe hand model is fetched with `bun run models:hand`. `/hand.html` on the dev server shows the fretting-hand fingertips, the string and fret each one maps to, and timing numbers.

## Training data

```sh
cd ml && uv sync
uv run python extract.py      # clips in ml/data/raw -> 1080p30 proxies + 10 fps frames
bun run label                 # labeling tool (from the repo root): one seed frame per clip
uv run python autolabel.py    # track the neck and snap every frame to the fret wires
uv run python export_yolo.py  # YOLO pose dataset in ml/data/yolo
uv run pytest                 # refinement, tracking and export tests
```
