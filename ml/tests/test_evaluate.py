import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import evaluate as ev
import refine as rf


def test_fret_spacing_uses_the_nearer_neighbour_on_the_same_edge():
    pts = np.zeros((26, 3))
    pts[:, :2] = rf.TEMPLATE  # mm, spacing shrinks up the neck
    sp = ev.fret_spacing(pts)
    assert np.isclose(sp[0], rf.fret_x(1), atol=0.05)  # nut: only fret 1 (taper adds a hair)
    assert np.isclose(sp[24], rf.fret_x(12) - rf.fret_x(11), atol=0.05)  # fret 12: only 11
    # fret 5: the gap towards fret 6 is the smaller one
    assert np.isclose(sp[10], rf.fret_x(6) - rf.fret_x(5), atol=0.5)


def rec(net_right, ref_ok=None, ref_right=None, nut="ok", visible=26):
    r = {"frame": "x", "visible": visible, "ms": None}
    r["net_err"] = None if net_right is None else [1.0] * len(net_right)
    r["net_right"] = net_right
    if ref_ok is not None:
        r.update(
            ref_ok=ref_ok,
            ref_right=ref_right,
            ref_nut_truth=nut,
            ref_nut=nut,
            ref_err=None if ref_right is None else [0.5] * len(ref_right),
        )
    return r


def test_summarize_separates_right_and_wrong_locks():
    good, bad = [True] * 26, [False] * 26
    recs = [
        rec(good, True, good),  # locked on the right frets
        rec(bad, True, bad, nut="missing"),  # locked one fret off
        rec(bad, False, bad, nut="hidden"),  # no lock
        rec(None, False, None, nut="hidden"),  # network found nothing
        rec(good, True, good, visible=0),  # neck out of frame: not counted
    ]
    s = ev.summarize(recs)
    assert s["frames"] == 4 and s["missed"] == 1
    assert s["ref_lock"] == 0.5 and s["ref_right"] == 0.25 and s["ref_wrong"] == 0.25
    assert s["ref_right_nut_visible"] == 1.0 and s["ref_right_nut_hidden"] == 0.0
    assert np.isclose(s["right_fret"], 1 / 3)


def test_frame_counts_as_right_with_ninety_percent_of_points():
    almost = [True] * 24 + [False] * 2  # 92%
    s = ev.summarize([rec(almost, True, almost)])
    assert s["ref_right"] == 1.0 and s["net_frame_right"] == 1.0


def test_letterbox_matches_the_browser_centring():
    img = np.zeros((1080, 1920, 3), np.uint8)
    canvas, s, px, py = ev.letterbox(img, 640)
    assert canvas.shape == (640, 640, 3) and np.isclose(s, 1 / 3)
    assert px == 0 and np.isclose(py, (640 - 360) / 2)
