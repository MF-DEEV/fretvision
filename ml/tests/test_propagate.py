import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import propagate as pg


def neck_points() -> np.ndarray:
    # 13 fret lines between a bass and a treble edge, like a labeled neck
    xs = np.linspace(700, 120, 13)
    bass = np.stack([xs, 230 + (700 - xs) * 0.12], axis=1)
    treble = np.stack([xs + 15, 300 + (700 - xs) * 0.2], axis=1)
    pts = np.empty((26, 2))
    pts[0::2], pts[1::2] = bass, treble
    return pts


def texture(rng) -> np.ndarray:
    tex = rng.integers(0, 255, (700, 1100), dtype=np.uint8)
    tex = cv2.GaussianBlur(tex, (0, 0), 2.0)
    for x in range(100, 1000, 45):  # fret-like bright lines
        cv2.line(tex, (x, 0), (x + 30, 700), 255, 2)
    return tex


def motion(k: int) -> np.ndarray:
    a = np.deg2rad(0.25 * k)
    s = 1 + 0.002 * k
    rot = np.array(
        [[s * np.cos(a), -s * np.sin(a), 0], [s * np.sin(a), s * np.cos(a), 0], [0, 0, 1]]
    )
    shift = np.array([[1, 0, 2.0 * k - 40], [0, 1, 1.2 * k - 20], [0, 0, 1]])
    persp = np.array([[1, 0, 0], [0, 1, 0], [2e-6 * k, 0, 1]])
    return shift @ persp @ rot


def make_frames(n: int, occluder: bool):
    rng = np.random.default_rng(0)
    tex = texture(rng)
    frames, truth = [], []
    for k in range(n):
        h = motion(k)
        img = cv2.warpPerspective(tex, h, (960, 540))
        if occluder:  # a "hand" moving on its own across the neck
            cv2.ellipse(img, (420 - 4 * k, 300 + 2 * k), (70, 45), 20, 0, 360, 200, -1)
        frames.append(img)
        truth.append(pg.apply_h(h, neck_points()))
    return frames, truth


def test_tracks_a_moving_plane_with_occluder():
    frames, truth = make_frames(40, occluder=True)
    out = pg.track(frames, truth[0], scale=1.0)
    assert all(p is not None for p in out)
    err = max(np.max(np.linalg.norm(p - t, axis=1)) for p, t in zip(out, truth))
    assert err < 1.0, err


def test_blend_between_keyframes_beats_one_direction():
    frames, truth = make_frames(31, occluder=False)
    job = pg.Job("between", 0, 30, truth[0], truth[30])
    res = pg.run_job(job, frames, scale=1.0)
    assert set(res) == set(range(1, 30))
    for i, (pts, q) in res.items():
        assert q is not None and q < 1.0
        assert np.max(np.linalg.norm(pts - truth[i], axis=1)) < 0.6


def test_lost_tracking_returns_none():
    frames, truth = make_frames(5, occluder=False)
    frames[3] = np.zeros_like(frames[3])  # camera covered
    out = pg.track(frames, truth[0], scale=1.0)
    assert out[1] is not None and out[3] is None and out[4] is None


def lab(t, status="labeled", source="manual"):
    return {"t": t, "status": status, "source": source, "points": [[0, 0, 2]] * 26}


def test_plan_jobs_respects_empty_frames_and_edges():
    labels = {
        0: lab(0),
        20: lab(20),
        40: lab(40, "empty"),
        60: lab(60),
        50: lab(50, source="propagated"),
    }
    jobs = pg.plan_jobs(labels, count=100, step=3)
    got = [(j.kind, j.a, j.b) for j in jobs]
    assert ("between", 0, 60) in got
    assert ("after", 60, 117) in got  # stops before the empty frame at t=40
    assert ("before", 123, 180) in got  # starts after the empty frame
    assert ("after", 180, 240) in got  # 2 s past the last keyframe
    assert not any(k == "before" and a == 0 and b == 0 for k, a, b in got)
