# Contributing

Found a bug or missing something? Open an issue first, unless the fix is small. For a vulnerability, see [SECURITY.md](SECURITY.md) instead.

## Set up

You need [Bun](https://bun.sh). For the training pipeline in `ml/`, also [uv](https://docs.astral.sh/uv/) and ffmpeg.

```sh
bun install
bun run models:hand
bun run dev
```

No trained fretboard model is published, so without one of your own the app can't find the neck in the camera picture. The library, the tab strip, the note check and the finger-check code can be worked on without it. The README's [Training pipeline](README.md#training-pipeline) says how to train one.

## What's where

- `src/vision` and `src/geometry`: finding and following the neck
- `src/audio`: the note check and tuning
- `src/hand`: the finger check
- `src/song`: reading alphaTex and picking fingers
- `src/practice`, `src/library`, `src/progress`, `src/settings`, `src/onboarding`, `src/tutorial`: the screens
- `src/i18n`: every visible string, in English and Polish
- `ml`: labelling, training and evaluation in Python

## Send a change

1. Branch from `dev`, the default branch.
2. Add a test that fails without your change, where a test is possible.
3. Run `bun run check`. If you touched `ml/`, also run `uv run ruff check . && uv run ruff format --check . && uv run pytest` there. CI runs the same checks.
4. Open a pull request against `dev`.

New text in the interface needs both languages. Changes to tracking or to the note check should come with a measurement from before and after, using the scripts in the README's [Accuracy](README.md#accuracy) section.

Don't add tabs of songs that are under copyright. `songs/public` is for public-domain music, and `songs/private` stays out of git.

Contributions are licensed under [MIT](LICENSE), like the rest of the project.
