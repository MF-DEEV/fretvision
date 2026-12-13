"""Augmentations aimed at what changes between real recordings, not generic distortion.

Ultralytics calls an Albumentations step after mosaic and the affine warp; without the
albumentations package it does nothing, so `install()` puts FretAug in its place. It
only changes pixels (keypoints keep their positions and visibility), so the network
learns to place frets it cannot see from the rest of the neck, as refine needs.
"""

import random

import cv2
import numpy as np

# fretting hand: elongated skin blobs across the neck between two fret lines
SKIN_BGR = ((95, 130), (120, 175), (160, 235))  # ranges per channel, light to tanned


def _neck_lines(kp: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    """(bass, treble) point pairs of the 13 fret lines of one instance (26, 3)."""
    return [(kp[2 * f, :2], kp[2 * f + 1, :2]) for f in range(13)]


def hand_occlusion(img: np.ndarray, kp: np.ndarray, rng: random.Random) -> None:
    """Paints 2-4 finger-like blobs over one fret slot and maybe a thumb/palm blob."""
    lines = _neck_lines(kp)
    f = min(int(rng.expovariate(1 / 3.5)), 11)  # low frets (near the nut) most often
    (b0, t0), (b1, t1) = lines[f], lines[f + 1]
    if not (np.isfinite(b0).all() and np.isfinite(b1).all()) or np.allclose(b0, t0):
        return
    across = t0 - b0
    width = float(np.linalg.norm(across))
    along = (b1 + t1) / 2 - (b0 + t0) / 2
    spacing = float(np.linalg.norm(along))
    if width < 4 or spacing < 2:
        return
    angle = float(np.degrees(np.arctan2(across[1], across[0])))
    color = tuple(rng.uniform(*r) for r in SKIN_BGR)
    layer = img.copy()
    mask = np.zeros(img.shape[:2], np.float32)
    for _ in range(rng.randint(2, 4)):
        s = rng.uniform(0.0, 1.0)  # position across the strings
        c = b0 + across * s + along * rng.uniform(0.3, 0.8)
        axes = (rng.uniform(0.15, 0.35) * width, rng.uniform(0.25, 0.45) * spacing + 1)
        shade = tuple(min(255, max(0, v * rng.uniform(0.85, 1.1))) for v in color)
        args = (
            c.round().astype(int).tolist(),
            (int(axes[0]), int(axes[1])),
            angle + rng.uniform(-15, 15),
            0,
            360,
        )
        cv2.ellipse(layer, *args, shade, -1, cv2.LINE_AA)
        cv2.ellipse(mask, *args, 1.0, -1, cv2.LINE_AA)
    if rng.random() < 0.5:  # thumb or palm behind the bass edge
        c = b0 + along * 0.5 - across * rng.uniform(0.0, 0.3)
        args = (
            c.round().astype(int).tolist(),
            (int(rng.uniform(0.2, 0.5) * width), int(rng.uniform(0.6, 1.5) * spacing) + 1),
            angle,
            0,
            360,
        )
        cv2.ellipse(layer, *args, color, -1, cv2.LINE_AA)
        cv2.ellipse(mask, *args, 1.0, -1, cv2.LINE_AA)
    if rng.random() < 0.5:  # soft edges, as skin out of focus
        mask = cv2.GaussianBlur(mask, (3, 3), 0)
    m = mask[..., None]
    img[:] = (img * (1 - m) + layer * m).round().astype(np.uint8)


def motion_blur(img: np.ndarray, rng: random.Random, max_len: int) -> None:
    n = rng.randint(3, max(3, max_len))
    k = np.zeros((n, n), np.float32)
    k[n // 2, :] = 1.0 / n
    rot = cv2.getRotationMatrix2D((n / 2 - 0.5, n / 2 - 0.5), rng.uniform(0, 180), 1.0)
    k = cv2.warpAffine(k, rot, (n, n))
    k /= max(k.sum(), 1e-6)
    img[:] = cv2.filter2D(img, -1, k)


def white_balance(img: np.ndarray, rng: random.Random) -> None:
    """Per-channel gains (lamp vs daylight), exposure and gamma."""
    gains = np.array([rng.uniform(0.85, 1.15) for _ in range(3)], np.float32)
    gains *= rng.uniform(0.7, 1.3)
    gamma = rng.uniform(0.8, 1.25)
    lut = np.clip(
        ((np.arange(256, dtype=np.float32) / 255) ** gamma)[:, None] * gains * 255, 0, 255
    )
    lut = lut.astype(np.uint8)
    for c in range(3):
        img[..., c] = lut[img[..., c], c]


def sensor_noise(img: np.ndarray, rng: random.Random) -> None:
    sigma = rng.uniform(2, 6)
    noise = np.random.default_rng(rng.getrandbits(32)).normal(0, sigma, img.shape)
    img[:] = np.clip(img.astype(np.float32) + noise, 0, 255).astype(np.uint8)


class FretAug:
    """Drop-in for ultralytics' Albumentations step (same call signature)."""

    P_HAND, P_BLUR, P_WB, P_NOISE = 0.5, 0.3, 0.5, 0.2

    def __init__(self, p: float = 1.0, transforms=None, flip_idx=None) -> None:
        self.p = p
        self.rng = random.Random()

    def __call__(self, labels: dict) -> dict:
        img = labels["img"]
        if img.ndim != 3 or img.shape[2] != 3:
            return labels
        img = np.ascontiguousarray(img)
        rng = self.rng
        inst = labels.get("instances")
        kps = getattr(inst, "keypoints", None)
        if kps is not None and len(kps) and rng.random() < self.P_HAND:
            if getattr(inst, "normalized", False):
                kps = kps.copy()
                kps[..., 0] *= img.shape[1]
                kps[..., 1] *= img.shape[0]
            for kp in kps:
                hand_occlusion(img, kp, rng)
        if rng.random() < self.P_WB:
            white_balance(img, rng)
        if rng.random() < self.P_BLUR:
            motion_blur(img, rng, max_len=max(3, round(9 * img.shape[1] / 640)))
        if rng.random() < self.P_NOISE:
            sensor_noise(img, rng)
        labels["img"] = img
        return labels


class BlurAug(FretAug):
    """Motion blur only: the neck moving during the exposure."""

    P_HAND, P_BLUR, P_WB, P_NOISE = 0.0, 0.4, 0.0, 0.0


def install(blur_only: bool = False) -> None:
    """Replaces the (inactive) Albumentations step of the YOLO training pipeline."""
    import ultralytics.data.augment as aug

    aug.Albumentations = BlurAug if blur_only else FretAug
