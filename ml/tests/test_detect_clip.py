import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import detect_clip as dc


def test_every_frame_gets_a_guess_or_none(tmp_path, monkeypatch):
    (tmp_path / "proxy").mkdir()
    path = tmp_path / "proxy" / "A.mp4"
    out = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), 30, (64, 48))
    for i in range(5):
        out.write(np.full((48, 64, 3), 40 * i, np.uint8))
    out.release()
    monkeypatch.setattr(dc, "DATA", tmp_path)
    calls = []

    def fake(model, img, imgsz, device):
        calls.append(img.shape)
        # no neck in the dark first frame
        return None if img.mean() < 20 else np.arange(52, dtype=float).reshape(26, 2)

    monkeypatch.setattr(dc, "predict_points", fake)
    res = dc.detect_clip(object(), "A", 800, "cpu")
    assert (res["width"], res["height"], res["fps"]) == (64, 48, 30)
    assert len(res["points"]) == len(calls) == 5
    assert res["points"][0] is None
    assert res["points"][1][3] == [6.0, 7.0]
