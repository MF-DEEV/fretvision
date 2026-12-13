import random
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import augment
import refine as rf


class Inst:
    def __init__(self, kps, normalized=False):
        self.keypoints = kps
        self.normalized = normalized


def neck_kps(scale=1.0) -> np.ndarray:
    """One neck across a 640 px canvas: (1, 26, 3) pixels, all visible."""
    h = rf.fit_h(
        rf.TEMPLATE[[0, 1, 24, 25]],
        np.array([[560, 300], [575, 330], [250, 330], [258, 372]], float),
    )
    kp = np.ones((1, 26, 3))
    kp[0, :, :2] = rf.project(h, rf.TEMPLATE) * scale
    return kp


def labels(kps, normalized=False):
    rng = np.random.default_rng(0)
    img = rng.integers(60, 120, (640, 640, 3), dtype=np.uint8)
    return {"img": img, "instances": Inst(kps.copy(), normalized)}


def test_fretaug_changes_pixels_but_never_the_keypoints():
    a = augment.FretAug(p=1.0, transforms=None, flip_idx=list(range(26)))
    a.P_HAND = a.P_BLUR = a.P_WB = a.P_NOISE = 1.0
    kps = neck_kps()
    lab = labels(kps)
    before = lab["img"].copy()
    out = a(lab)
    assert out["img"].shape == before.shape and out["img"].dtype == np.uint8
    assert np.abs(out["img"].astype(int) - before).mean() > 1
    assert np.array_equal(out["instances"].keypoints, kps)


def test_hand_paints_skin_between_two_fret_lines():
    kp = neck_kps()[0]
    img = np.zeros((640, 640, 3), np.uint8)
    augment.hand_occlusion(img, kp, random.Random(3))
    _, xs = np.nonzero(img.max(axis=2) > 50)
    assert len(xs) > 30  # something was painted
    lo, hi = kp[:, 0].min() - 80, kp[:, 0].max() + 80
    assert lo <= xs.min() and xs.max() <= hi  # near the neck, not anywhere


def test_normalized_keypoints_are_scaled_to_pixels():
    a = augment.FretAug()
    a.P_HAND, a.P_BLUR, a.P_WB, a.P_NOISE = 1.0, 0.0, 0.0, 0.0
    lab = labels(neck_kps(scale=1 / 640), normalized=True)
    before = lab["img"].copy()
    a(lab)
    changed = np.nonzero(np.abs(lab["img"].astype(int) - before).max(axis=2) > 30)
    assert len(changed[1]) > 30 and changed[1].min() > 150  # painted on the neck (x 250-575)


def test_empty_instances_only_get_photometric_changes():
    a = augment.FretAug()
    a.P_HAND, a.P_BLUR, a.P_WB, a.P_NOISE = 1.0, 0.0, 1.0, 0.0
    lab = labels(np.zeros((0, 26, 3)))
    out = a(lab)
    assert out["img"].shape == (640, 640, 3)


def test_blur_only_aug_leaves_colours_and_hand_alone():
    a = augment.BlurAug()
    assert a.P_HAND == a.P_WB == a.P_NOISE == 0.0 and a.P_BLUR > 0
    a.P_BLUR = 1.0
    lab = labels(neck_kps())
    before = lab["img"].astype(float)
    out = a(lab)["img"].astype(float)
    assert abs(out.mean() - before.mean()) < 1.0  # a blur keeps the brightness
    assert out.std() < before.std()  # and smooths the noise texture
