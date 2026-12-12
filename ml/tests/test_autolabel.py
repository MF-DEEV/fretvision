import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import autolabel as al
import refine as rf

CORNERS = np.array([[1520, 600], [1569, 698], [813, 793], [838, 926]], float)
H = rf.fit_h(rf.TEMPLATE[[0, 1, 24, 25]], CORNERS)


def refined(h, nut="ok", ok=True):
    return rf.Refined(h, rf.project(h, rf.TEMPLATE), 0.4, 12, nut, ok)


def shifted(h, dx):
    return np.array([[1, 0, dx], [0, 1, 0], [0, 0, 1]], float) @ h


def test_min_fret_spacing_is_the_last_fret_gap():
    pts = rf.project(H, rf.TEMPLATE)
    gap_12 = np.linalg.norm(pts[24] - pts[22])
    assert abs(al.min_fret_spacing(H) - gap_12) < 1e-6
    assert 30 < al.min_fret_spacing(H) < 60


def test_confirmed_nut_accepts_any_correction():
    assert al.accept(refined(H @ rf.fret_shift(1), nut="ok"), H)


def test_unconfirmed_slide_is_rejected():
    for nut in ("missing", "hidden"):
        assert not al.accept(refined(H @ rf.fret_shift(1), nut=nut), H)
        assert not al.accept(refined(H @ rf.fret_shift(-1), nut=nut), H)


def test_unconfirmed_small_correction_is_accepted():
    small = 0.25 * al.min_fret_spacing(H)
    assert al.accept(refined(shifted(H, small), nut="missing"), H)
    assert not al.accept(refined(shifted(H, 0.6 * al.min_fret_spacing(H)), nut="missing"), H)


def test_bad_fit_is_rejected():
    assert not al.accept(refined(H, ok=False), H)
