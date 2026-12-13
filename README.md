<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/fv-lockup-reversed.svg">
    <img src="docs/brand/fv-lockup.svg" alt="fretvision" width="280">
  </picture>
</p>

# fretvision

fretvision is a browser app for practising classical guitar in front of a camera. You put a phone on a tripod (usually an iPhone through Continuity Camera) and point it at the neck. The app finds the fretboard, follows it as the guitar moves and draws the finger positions for the current song on the mirrored live image. Under the video sits a tab strip driven by a practice clock. The microphone checks that the right notes sounded, and a hand model checks that the right finger is on the right string and fret. All of it runs locally in the browser.

<!-- demo GIF goes here -->

## What it does

### Fretboard overlay

The app finds the nut and frets 1 to 12, tracks the neck and puts a numbered dot for each note just behind its fret wire, on the right string. Open strings get an empty ring at the nut, and the next note gets a ring that closes when it is time to play. Tabs rarely say which finger to use, so the app assigns one finger per fret and keeps hand shifts to a minimum. Finger numbers, note names, fret numbers and string lines can each be switched on or off.

### Song view

An alphaTab tab strip runs with its own cursor. Click a bar to jump to it, or drag across bars to loop them. The practice clock has a wait mode (the cursor holds until the microphone, the finger check or Enter confirms the beat), an A-B loop, a count-in, a metronome and tempo from 40% to 120%. A side panel lists the song sections and the current and next chord with finger numbers. Keyboard shortcuts cover play and pause, stepping, the loop, tempo, wait mode, the metronome and full screen.

### Note check

The microphone listens for the notes of the current beat and returns hit, partial, miss or silence. The dots on the neck show which notes were heard and which are missing. A tuning step measures the open strings, so the check follows a guitar that is not at standard pitch. If that step was skipped, the practice screen notices when every note comes out the same interval off and adopts the guitar's tuning (with undo), or asks first when only a note or two agree.

### Finger check

MediaPipe's hand landmarker finds the fretting hand, and each dot turns into a check mark or an empty ring with a cross. The interface is monochrome on purpose and shows right and wrong by shape.

### Other screens

- a library of songs with search (Cmd+K or Ctrl+K), pinning and practice stats;
- a session summary with time, accuracy, longest streak and the hardest bars (click one to loop it), plus "again" and "10% slower";
- a progress page;
- a first-run wizard at `/start` that sets up the camera, the neck and the microphone with tuning, where every step can be skipped;
- a settings sheet for the camera and mirror, overlay layers, right- or left-handed guitar, tuning, live model timings and shortcuts.

The interface is in English and Polish. It follows the browser's language (Polish for `pl*`, English otherwise) until a language is picked in the settings. A script can force English before the app loads with `localStorage.setItem('fretvision.settings', JSON.stringify({ v: 1, lang: 'en' }))`.

## How it works

### Vision (`src/vision`, `src/geometry`)

1. The app asks the camera for 1920x1080 at 60 fps and picks an iPhone camera by default. Video frames go to a Web Worker as `ImageBitmap`s, so the UI thread stays free.
2. A YOLO26s-pose network (trained with Ultralytics, exported to ONNX) predicts 26 keypoints: the nut and frets 1 to 12, each at both edges of the fretboard. It runs in onnxruntime-web on WebGPU and falls back to WebAssembly when WebGPU is missing.
3. Refinement snaps that rough guess to the image. The frame is warped on the GPU (WebGL2) into template space, millimetres along and across the neck. There, fret wires and fretboard edges are found with RANSAC line fits, and a new homography is fitted to them. Fret spacing is self-similar, so a grid shifted by a whole fret fits the wires just as well, and the nut settles the numbering. It is found by colour: in CIE Lab, cream bone separates from pink skin. This code is a TypeScript port of `ml/refine.py`, which also labels the training data.
4. The tracker uses the network only to find the neck. After that, each frame is refined without the network, starting from where the neck should be: the last pose carried on at its measured speed (from the camera's frame times), then lined up with the last good rectified view by matching brightness profiles along and across the neck (`align.ts`). That reaches about 16 mm, while refinement alone catches about 4 mm across the neck and a third of a fret along it. An update has to stay close to where it started and keep the neck's width. Without the nut it also has to keep the neck's length in the picture, since a slide by a whole fret makes the neck 5.9% shorter or longer. The nut is re-checked from time to time, and after 6 failed frames the tracker goes back to searching.
5. The template is a classical neck: 650 mm scale, 52 mm wide at the nut, 62 mm at the 12th fret, frets at 650 x (1 - 2^(-n/12)) mm. The template-to-image homography places every string and fret position. String lines were measured on labelled frames (`ml/strings.py`), and the offset for the current camera view is read live from the rectified neck. A One Euro filter smooths the points, and the overlay is drawn on a canvas over the mirrored video at 60 fps.

### Note check (`src/audio`)

The microphone is opened with echo cancellation, noise suppression and auto gain switched off, and its signal goes through an AudioWorklet into a Web Worker. Plucks are found as spectral flux onsets. After each onset, the new part of the spectrum (minus what was already ringing) is decomposed into harmonic templates for every guitar pitch with non-negative least squares (NNLS). Each expected note has to show its own harmonics as real peaks, and an octave inside a chord counts on the evidence of the note below it. The tab says which notes to expect, so the detector only checks whether those notes just started instead of transcribing the audio.

### Finger check (`src/hand`)

The MediaPipe Hand Landmarker (21 points per hand, GPU delegate) runs in a second worker next to the vision worker. The fretting hand is the one whose fingertips lie over the fretboard; MediaPipe's left/right label only breaks ties. Each fingertip goes through the inverse homography into template millimetres. The fret is the space between two wires, and the string is the nearest string line. A note's verdict (correct, wrong place, missing) changes only when 4 of 5 frames agree, so the dots do not flicker.

## Requirements

- A desktop browser with WebGL2 in workers (OffscreenCanvas), AudioWorklet and WebGPU (without WebGPU the network falls back to WebAssembly). The app has been built and measured in desktop Chrome on an Apple Silicon Mac (M4 Pro). Other browsers and platforms have not been tested.
- A camera that sees the whole neck from the nut to the 12th fret. The app was built with an iPhone on a tripod through Continuity Camera.
- A microphone for the note check. The app works without one, but then there is no note check and the session summary has no accuracy.
- A classical guitar: the geometry assumes a 650 mm scale.
- [Bun](https://bun.sh) for the app. For training: [uv](https://docs.astral.sh/uv/) (Python 3.12), ffmpeg, and an Apple Silicon Mac, since `train.py` and `evaluate.py` run on the `mps` device.

## Run

```sh
bun install
bun run models:hand
bun run dev
```

`bun run models:hand` downloads the MediaPipe hand model. The fretboard model has to be trained first (see [Models](#models)). The dev server runs on http://localhost:5173.

Songs are alphaTex files in `songs/public` (in git; it holds Romanza, a public-domain piece) and `songs/private` (gitignored, for transcriptions you cannot share). The song list is served by a dev-only Vite plugin (`tools/labeler-api.ts`), so for now the app runs from `bun run dev` only; a production build has no songs. Importing from Guitar Pro files or screenshots is not built yet.

The dev server also has three tool pages:

- `/hand.html` shows the fretting-hand fingertips, the string and fret each one maps to, and timings.
- `/audio.html` covers free listening, the note check, tuning calibration and wait mode on Romanza.
- `/label.html` (`bun run label`) is the labelling tool for training data.

Other scripts:

| Command                                            | What it does                                                     |
| -------------------------------------------------- | ---------------------------------------------------------------- |
| `bun run check`                                    | typecheck, lint (oxlint), format check, tests (Vitest) and build |
| `bun run tab <file>`                               | prints an alphaTex or Guitar Pro file as ASCII tab               |
| `bun run bench:audio`                              | synthetic note-check benchmark                                   |
| `bun scripts/audio-guitarset.ts --dir <GuitarSet>` | note check on GuitarSet microphone recordings                    |
| `bun scripts/audio-clips.ts --labels --dir`        | note check on your own recordings against a note transcription   |

## Models

The models live in `public/models/`, which is gitignored.

| File                               | What it is                                                                                    | How to get it                              |
| ---------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `fretboard.onnx`, `fretboard.json` | YOLO26s-pose fretboard keypoints; the JSON holds input size, keypoint count and output layout | train and export it (below)                |
| `hand_landmarker.task`             | MediaPipe Hand Landmarker (float16)                                                           | `bun run models:hand` (checks the SHA-256) |

No trained fretboard model is published, and the recordings and labels (`ml/data`) are not in the repo either, so training needs your own clips. The app reads the input size from `fretboard.json`, so exports at different sizes work without code changes.

## Training pipeline

Recordings: an iPhone on a tripod, 1080p at 60 fps, the whole neck from the nut to the 12th fret in frame, normal playing with some guitar movement. Put the clips in `ml/data/raw/`.

Run these from `ml/` unless noted:

1. `uv sync` installs Python 3.12, Ultralytics, OpenCV and ONNX.
2. `uv run python extract.py` turns each clip into a 1080p30 proxy and frames every 0.1 s (needs ffmpeg).
3. `bun run label` (from the repo root) opens the labelling tool. Click four points on one seed frame per clip: where the nut and a fret meet both fretboard edges.
4. `uv run python autolabel.py` tracks the neck through every clip and snaps each frame to the fret wires. Frames it is unsure about show up under "Do sprawdzenia" in the labelling tool, where Enter accepts a frame and dragging a point fixes it.
5. `uv run python export_yolo.py` builds the YOLO pose dataset in `ml/data/yolo`. The last 15% of every clip goes to validation.
6. `uv run python train.py --imgsz 800 --epochs 35` trains from the COCO-pretrained `yolo26s-pose.pt` into `ml/runs/yolo26s-pose-800/`.
7. `uv run python export_onnx.py runs/yolo26s-pose-800/weights/best.pt --imgsz 800` writes `public/models/fretboard.onnx` and `fretboard.json`. With `--check <frame>` it also compares the ONNX output with PyTorch.
8. `uv run pytest` runs the refinement, tracking and export tests.

Pass the same `--imgsz` to `train.py` and `export_onnx.py` (the scripts default to 960; the shipped model uses 800). To measure a model on a clip it never saw, build a split without that clip (`uv run python export_yolo.py --out data/yolo_holdout --holdout <clip>`), train with `--data data/yolo_holdout/data.yaml` and run `uv run python evaluate.py <weights> --imgsz 800 --refine`. It reports keypoint error in pixels, how often a point lands on its own fret and, with `--refine`, how often refinement locks onto the right frets. `uv run python loco.py --name <config> --imgsz 800` does this for every clip in turn, and `uv run python replay_lock.py` replays the tracker's lock rule on the evaluated clips.

To test the live tracker on the recordings, `uv run python detect_clip.py <weights> <clips> --imgsz 800 --out <dir>` stores the network's guess for every frame, and `bun scripts/track-replay.ts --det <dir>` (from the repo root) runs `src/vision/tracker.ts` over the 30 fps proxies with simulated time. It reports the share of time locked (overall and while the neck moves), lost locks per minute, time to recover and locks on the wrong frets, all against the labels.

## Accuracy

All of this was measured on the author's own recordings (6 clips from an iPhone on a tripod); the speed numbers come from an M4 Pro Mac. [PLAN.md](PLAN.md) has the full record.

### Finding the neck

In the leave-one-clip-out runs, a model is trained without one clip and tested on it. The score is the share of frames where the network plus refinement locks onto the correct frets.

| Held-out clip            | 640 px input | 800 px input |
| ------------------------ | ------------ | ------------ |
| IMG_4310 (from the side) | 98.8%        | 96.4%        |
| IMG_4311 (backlit)       | 5.1%         | 38.9%        |
| IMG_4313 (from below)    | 68.3%        | 70.6%        |
| Mean                     | 57.4%        | 68.6%        |

The larger input copes better with camera views it has not seen, so the app ships the 800 px model. A view far from the training clips (the backlit one) is still the weak spot. On frames from the clips it was trained on, the final 800 px model (35 epochs on all clips) lands on the right frets in 93.1% of validation frames, against 94.0% for 640 px, a gap of 5 frames out of 612. When the nut is hidden, the tracker locks only after 4 consecutive frames over 600 ms agree on the frets. Replaying 3 clips, wrong locks fall from 5.1% (1 frame) to 0.5% (3 frames) and 0% (4 frames), and just as many starts still lock.

### Refinement and strings

Started 15 px off, the browser refinement returns to the labels with a median error of 0.4 px. The old assumed string positions were off by 2.1 mm RMS. Measured string lines bring that to 1.4 mm on a new clip, and to 1.0 mm with the live per-view offset.

### Tracking in motion

Replaying the tracker over all clips (7.5 minutes with `scripts/track-replay.ts`, using step costs measured in Chrome) showed that every lost lock began with refinement failing to snap: the neck had moved further between two frames than refinement can reach. None came from the fret-slide check. With the prediction and the coarse alignment, and without the clip whose labels are unreliable, the neck is locked 90.0% of the time instead of 86.0%, and 85.6% instead of 70.5% while it moves. Lost locks drop from 8.5 to 4.4 a minute, and locks on the wrong frets from 15 of 3352 judged frames to 1 of 3490. In Chrome, with the fake camera playing the moving parts of four clips at 720p (two runs each), the neck is locked 65.5% of the time instead of 50.5%, and 74% instead of 37% while it moves. When the nut is in view, the lock comes back about 0.15 s after a loss instead of 0.6 s. One frame of 793 landed on the wrong frets, against none of 681 before.

### Finger check

On 27 hand-checked frames from 6 clips, the fret was right for 72 of 77 fingers, and the string for 19 of 21 where it could be read reliably. A lifted finger still maps onto the neck, overlapping fingers can give MediaPipe two tips on one finger, and fingertip error can be as large as the string spacing.

### Note check

- Synthetic plucks (Karplus-Strong, 600 trials, `bun run bench:audio`): note precision 97.5%, recall 93.3%. Correct plays were accepted 89.9% of the time, and wrong ones (a semitone off, an octave off, a missing note, silence) were rejected 94.5% of the time. The verdict arrives about 101 ms after the pluck.
- GuitarSet (60 microphone recordings, 3115 plucks): 96.9% hits on single plucked notes, 63% on plucked chords on steel strings. A wrong octave was rejected 85% of the time, a wrong semitone 97%.
- In the browser through a fake microphone: 9 of 9 verdicts were right, and wait mode passed all 36 beats of Romanza. Latency from the pluck to the verdict was 101-108 ms for hits and about 146 ms otherwise.
- Six iPhone clips of a nylon-string guitar tuned 4 semitones up (845 plucks, Basic Pitch onsets as the reference, `scripts/audio-clips.ts`): with the tuning calibrated, 69.9% of open strings and 51.9% of single notes got a hit, and a wrong semitone was still rejected 99.4% of the time. Without calibration, 0.4% of plucks matched the tab; the practice screen learned the tuning within 6-17 seconds in five of the six clips, and never prompted on GuitarSet's in-tune guitars.

### Speed

In Chrome on WebGPU, the 800 px network takes about 61 ms per frame (34 ms at 640 px), but it only runs while the app searches for the neck. Live tracking takes 22-29 ms per frame. The hand landmarker takes 11-16 ms per frame in its own worker and gives 30 results per second, while the neck keeps updating about 30 times per second. The UI stays at 60 fps throughout (longest frame gap 16.8 ms).

## Privacy

Camera frames, audio and hand landmarks never leave the browser. There is no backend and no analytics. The ONNX and MediaPipe runtimes, the fonts and alphaTab's music font are bundled from npm packages. The only server is the local Vite dev server, which reads song files from `songs/`. The one download is `bun run models:hand`, which fetches the hand model from Google's model storage once. Settings, tuning, pins and progress stay in `localStorage` under `fretvision.*` keys.

## Status

Work in progress. The camera overlay, tracking, tab strip and practice clock, note check, finger check, wizard, settings, session summary and progress tracking work. Still open:

- legato (hammer-ons, slides) has no pluck, so the note check does not detect it;
- songs can only be added as alphaTex files;
- the demo GIF and making the repository public.

[PLAN.md](PLAN.md) (in Polish) is the detailed record of what is done and how it was measured. [docs/DESIGN.md](docs/DESIGN.md) covers the interface, and [docs/brand](docs/brand/README.md) covers the logo.

## Licence

The code written for fretvision is under the [MIT licence](LICENSE).

The files in `src/components/animate-ui/` come from [Animate UI](https://animate-ui.com) and keep their own licence, MIT with the Commons Clause ([text](src/components/animate-ui/LICENSE.md)). It allows them to be used and shared as part of an application like this one, but not sold or redistributed on their own as components. The MIT licence above does not cover them.

The training scripts in `ml/` use Ultralytics, which is under AGPL-3.0. Ultralytics treats models trained with it as covered too, so if you publish or serve a model you trained, check their terms first. This repository ships no trained model. The app also depends on onnxruntime-web (MIT), MediaPipe Tasks Vision (Apache-2.0) and alphaTab (MPL-2.0).
