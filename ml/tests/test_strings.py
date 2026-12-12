import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import refine as rf
import strings as st

# true string lines y = a + b x (template mm), a classical spread
TRUE = {
    1: (20.3, 0.0102),
    2: (12.1, 0.004),
    3: (4.0, -0.0013),
    4: (-5.3, -0.0054),
    5: (-14.1, -0.011),
    6: (-22.6, -0.0172),
}
H_CANON = np.linalg.inv(rf.CANON)  # template mm -> canonical px: the image is the view


def scene(shift=(0.0, 0.0), finger=False) -> np.ndarray:
    """A rectified neck drawn straight in canonical pixels (BGR)."""
    w, h = rf.SIZE
    u, v = np.meshgrid(np.arange(w), np.arange(h))
    x, y = u / rf.RES + rf.X0, v / rf.RES + rf.Y0
    img = np.full((h, w), 20.0)
    board = (x > 0) & (np.abs(y) < st.half(np.maximum(x, 0)))
    img[board] = 60
    for a, b in TRUE.values():
        img[board & (np.abs(y - (a + shift[0]) - (b + shift[1]) * x) < 0.5)] = 190
    for n in range(1, 14):
        img[board & (np.abs(x - rf.fret_x(n)) < 0.6)] = 220
    bgr = np.repeat(img[..., None], 3, axis=2).astype(np.uint8)
    if finger:  # pink blob over fret spaces 4-6
        bgr[((x - 120) / 25) ** 2 + ((y - 5) / 14) ** 2 < 1] = (150, 165, 228)
    return bgr


def test_recovers_each_string_line():
    fits = st.fit_frame(st.frame_peaks(scene(), H_CANON), st.old_model)
    assert sorted(fits) == [1, 2, 3, 4, 5, 6]
    for s, (a, b, n, lo, hi) in fits.items():
        for x in (0.0, 150.0, 320.0):
            assert abs(a + b * x - (TRUE[s][0] + TRUE[s][1] * x)) < 0.15


def test_reads_around_a_finger():
    fits = st.fit_frame(st.frame_peaks(scene(finger=True), H_CANON), st.old_model)
    assert len(fits) >= 5
    for s, (a, b, *_) in fits.items():
        assert abs(a + b * 200 - (TRUE[s][0] + TRUE[s][1] * 200)) < 0.2


def test_population_takes_out_each_frame_shift():
    shifts = [(-1.0, 0.002), (0.8, -0.003), (0.2, 0.001)]
    fits = [st.fit_frame(st.frame_peaks(scene(sh), H_CANON), st.old_model) for sh in shifts]
    model, alpha, beta = st.population(st.samples(fits), len(fits))
    mean_a = np.mean([s[0] for s in shifts])
    mean_b = np.mean([s[1] for s in shifts])
    for s in range(1, 7):
        for x in (20.0, 300.0):
            want = TRUE[s][0] + mean_a + (TRUE[s][1] + mean_b) * x
            assert abs(model[s][0] + model[s][1] * x - want) < 0.15
    for i, (a, b) in enumerate(shifts):
        assert abs(alpha[i] + beta[i] * 150 - (a - mean_a + (b - mean_b) * 150)) < 0.15
