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
