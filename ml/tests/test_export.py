import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import export_yolo as ex


def pts(visible=26, x=100.0, y=50.0):
    return [[x + i * 10, y + i, 2 if i < visible else 0] for i in range(26)]


def test_kind_rules():
    assert ex.kind({"status": "labeled", "source": "manual", "points": pts()}) == "pos"
    assert ex.kind({"status": "empty", "source": "manual", "points": []}) == "neg"
    assert ex.kind({"status": "skip", "source": "manual", "points": []}) is None
    assert ex.kind({"status": "partial", "source": "manual", "points": []}) is None
    prop = {"status": "labeled", "source": "propagated", "points": pts(), "reviewed": False}
    assert ex.kind({**prop, "quality": 2.0}) == "pos"
    assert ex.kind({**prop, "quality": 9.0}) is None
    assert ex.kind({**prop, "quality": None}) is None
    assert ex.kind({**prop, "quality": None, "reviewed": True}) == "pos"
    assert ex.kind({"status": "labeled", "source": "manual", "points": pts(0)}) == "neg"
    auto = {"status": "labeled", "source": "auto", "points": pts(), "reviewed": False}
    assert ex.kind({**auto, "quality": 0.4}) == "pos"
    assert ex.kind({**auto, "quality": None}) is None
    assert ex.kind({**auto, "quality": None, "reviewed": True}) == "pos"


def test_yolo_line_normalises_and_hides_outside_points():
    line = ex.yolo_line(pts(visible=20), 1000, 500)
    parts = line.split()
    assert parts[0] == "0"
    assert len(parts) == 1 + 4 + 26 * 3
    cx, cy, bw, bh = map(float, parts[1:5])
    assert 0 < cx < 1 and 0 < cy < 1 and 0 < bw <= 1 and 0 < bh <= 1
    kp = parts[5:]
    assert kp[0:3] == ["0.100000", "0.100000", "2"]
    assert kp[-3:] == ["0", "0", "0"]


def test_yolo_line_box_stays_inside_image():
    edge = [[0.0 + i, 499.0, 2] for i in range(26)]
    cx, cy, bw, bh = map(float, ex.yolo_line(edge, 1000, 500).split()[1:5])
    assert cx - bw / 2 >= 0 and cy + bh / 2 <= 1.0 + 1e-9


def test_yolo_line_none_when_nothing_visible():
    assert ex.yolo_line(pts(visible=0), 1000, 500) is None


def test_split_has_gap_before_val():
    assert ex.split_of(0, 1000) == "train"
    assert ex.split_of(839, 1000) == "train"
    assert ex.split_of(845, 1000) is None
    assert ex.split_of(850, 1000) == "val"
    assert ex.split_of(999, 1000) == "val"


def test_build_holdout_and_stride(tmp_path, monkeypatch):
    import json

    data = tmp_path / "data"
    for clip, count in (("A", 40), ("B", 20)):
        (data / "frames" / clip).mkdir(parents=True)
        (data / "labels" / clip).mkdir(parents=True)
        (data / "frames" / clip / "manifest.json").write_text(
            json.dumps({"clip": clip, "count": count, "width": 1000, "height": 500})
        )
        for t in range(count):
            name = f"{clip}_t{t:05d}"
            (data / "frames" / clip / f"{name}.jpg").write_bytes(b"x")
            label = {"t": t, "status": "labeled", "source": "manual", "points": pts()}
            (data / "labels" / clip / f"{name}.json").write_text(json.dumps(label))
    monkeypatch.setattr(ex, "DATA", data)
    stats = ex.build(tmp_path / "yolo", holdout={"B"}, train_stride=2)
    assert stats["test_pos"] == 20  # all of B
    assert stats["val_pos"] == 6  # last 15% of A
    # A train frames before the gap (t < 24), every second one
    assert stats["train_pos"] == 12
    assert (tmp_path / "yolo" / "images" / "test" / "B_t00007.jpg").is_symlink()
