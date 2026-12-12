import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import refine as rf

# neck pose close to the real clips: nut on the right, 12th fret on the left
CORNERS = np.array([[1520, 600], [1569, 698], [813, 793], [838, 926]], float)
H_TRUE = rf.fit_h(rf.TEMPLATE[[0, 1, 24, 25]], CORNERS)


SS = 4  # render the template at 4x the canonical resolution to avoid rounding
RES = rf.RES * SS
CANON_HI = np.array([[1 / RES, 0, rf.X0], [0, 1 / RES, rf.Y0], [0, 0, 1]])


def u_hi(x: float) -> float:
    return (x - rf.X0) * RES


def v_hi(y: float) -> float:
    return (y - rf.Y0) * RES


def scene(skin_on_nut: bool = False) -> np.ndarray:
    """Renders a fretboard in template space and warps it into a 1080p frame."""
    w, h = rf.SIZE[0] * SS, rf.SIZE[1] * SS
    canon = np.zeros((h, w, 3), np.uint8)
    canon[:] = (28, 26, 24)  # dark shirt behind the neck
    xs = np.arange(w) / RES + rf.X0
    vv = np.arange(h)[:, None]
    hw = np.array([rf.half_width(max(x, 0.0)) for x in xs])[None, :]
    on_board = (vv >= v_hi(-hw)) & (vv < v_hi(hw))
    canon[on_board & (xs[None, :] >= 0)] = (60, 72, 95)  # rosewood
    canon[on_board & (xs[None, :] < 0) & (xs[None, :] >= -6)] = (170, 215, 235)  # cream nut
    head = (vv >= v_hi(-hw) - 15 * SS) & (vv < v_hi(hw) + 15 * SS) & (xs[None, :] < -6)
    canon[head] = (40, 70, 140)  # headstock
    for n in range(1, 14):  # 2.4 mm wide fret wires, only on the board
        x0, x1 = rf.fret_x(n) - 1.2, rf.fret_x(n) + 1.2
        cols = (xs >= x0) & (xs < x1)
        canon[on_board & cols[None, :]] = (215, 220, 225)
    for i in range(6):  # strings, about 4 mm inside the edges at the nut, 6 mm at fret 12
        pts = []
        for x in np.linspace(-6, rf.X1, 80):
            hwx = rf.half_width(max(x, 0.0))
            inset = 4 + 2 * max(x, 0.0) / rf.fret_x(12)
            y = -hwx + inset + (2 * (hwx - inset)) * i / 5
            pts.append((u_hi(x), v_hi(y)))
        cv2.polylines(
            canon, [np.round(np.array(pts)).astype(np.int32)], False, (190, 195, 200), 3 * SS
        )
    if skin_on_nut:  # a fingertip lying over the nut and the first millimetres
        center = (round(u_hi(-1)), round(v_hi(0)))
        cv2.ellipse(canon, center, (40 * SS, 70 * SS), 0, 0, 360, (150, 165, 225), -1)
    frame = np.full((1080, 1920, 3), (110, 110, 105), np.uint8)
    m = H_TRUE @ CANON_HI
    warped = cv2.warpPerspective(canon, m, (1920, 1080), flags=cv2.INTER_AREA)
    mask = cv2.warpPerspective(np.full((h, w), 255, np.uint8), m, (1920, 1080))
    frame[mask > 0] = warped[mask > 0]
    return cv2.GaussianBlur(frame, (0, 0), 0.8)


def perturb(h: np.ndarray, dx=8.0, dy=-6.0, deg=1.0, s=1.02) -> np.ndarray:
    c = CORNERS.mean(axis=0)
    a = np.deg2rad(deg)
    r = np.array([[s * np.cos(a), -s * np.sin(a), 0], [s * np.sin(a), s * np.cos(a), 0], [0, 0, 1]])
    t1 = np.array([[1, 0, -c[0]], [0, 1, -c[1]], [0, 0, 1]])
    t2 = np.array([[1, 0, c[0] + dx], [0, 1, c[1] + dy], [0, 0, 1]])
    return t2 @ r @ t1 @ h


TOL_PX = 0.5  # measured: ~0.05 px from the true pose on this scene


def err(h: np.ndarray) -> float:
    return float(
        np.max(np.linalg.norm(rf.project(h, rf.TEMPLATE) - rf.project(H_TRUE, rf.TEMPLATE), axis=1))
    )


def test_fret_shift_maps_fret_n_to_n_plus_k():
    for k in (-2, -1, 1, 3):
        m = rf.fret_shift(k)
        for n in range(10):
            x = rf.project(m, np.array([[rf.fret_x(n), 0.0]]))[0, 0]
            assert abs(x - rf.fret_x(n + k)) < 1e-9


def test_refine_snaps_a_rough_estimate_to_the_frets():
    img = scene()
    start = perturb(H_TRUE)
    assert err(start) > 8
    r = rf.refine(img, start)
    assert r.ok and r.nut == "ok" and r.wires >= 10
    assert err(r.h) < TOL_PX


def test_nut_score_tells_the_true_frets_from_a_slide():
    img = scene()
    assert rf.nut_score(img, H_TRUE) > rf.NUT_OK
    for k in (-1, 1, 2):
        assert rf.nut_score(img, H_TRUE @ rf.fret_shift(k)) < 0.2


def test_recover_undoes_a_slide_by_one_fret():
    img = scene()
    slid = rf.refine(img, H_TRUE @ rf.fret_shift(1))
    assert slid.wires >= 8  # a slide fits the frets almost perfectly...
    assert slid.nut == "missing"  # ...but the nut is not there
    fixed = rf.recover(img, slid)
    assert fixed is not None and err(fixed.h) < TOL_PX


def test_skin_over_the_nut_is_not_taken_for_bone_and_causes_no_slide():
    img = scene(skin_on_nut=True)
    assert rf.nut_state(img, H_TRUE) == "missing"
    assert rf.best_shift(img, H_TRUE) == 0


def test_nut_off_frame_is_hidden():
    img = scene()
    h = np.array([[1, 0, 2600], [0, 1, 0], [0, 0, 1]], float) @ H_TRUE  # neck moved off-frame
    assert rf.nut_state(img, h) == "hidden"


def test_acquire_snaps_a_far_guess_and_the_nut_picks_the_frets():
    img = scene()
    far = H_TRUE @ rf.fret_shift(0.45)  # almost half a fret off: one refine would miss
    r = rf.acquire(img, far)
    assert r.ok and r.nut == "ok" and err(r.h) < TOL_PX


def test_acquire_without_the_nut_keeps_the_candidate_closest_to_the_guess():
    img = scene(skin_on_nut=True)  # nut covered: slides cannot be told apart by the nut
    r = rf.acquire(img, perturb(H_TRUE, dx=4, dy=-3, deg=0.4, s=1.0))
    assert r.ok and err(r.h) < TOL_PX
