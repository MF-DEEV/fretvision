import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import refine as rf
import replay_lock as rl

H = rf.fit_h(
    rf.TEMPLATE[[0, 1, 24, 25]], np.array([[1520, 600], [1569, 698], [813, 793], [838, 926]], float)
)
TRUE = rf.project(H, rf.TEMPLATE)
SLID = rf.project(H @ rf.fret_shift(1), rf.TEMPLATE)


def frame(t, ok=True, nut="missing", slid=False, judge=True):
    return {
        "t": t,
        "ok": ok,
        "nut": nut,
        "pts": SLID if slid else TRUE,
        "right": not slid,
        "judge": judge,
    }


def test_nut_confirmed_frames_lock_at_once():
    seq = [frame(0, nut="ok"), frame(2, nut="ok")]
    assert rl.replay(seq, n=3, step=2) == [(1, True), (1, True)]


def test_unconfirmed_lock_needs_n_agreeing_frames_in_a_row():
    seq = [frame(0), frame(2), frame(4, ok=False), frame(6), frame(8), frame(10)]
    res = rl.replay(seq, n=3, step=2)
    assert res[0] == (6, True)  # the failed frame breaks the streak, three more are needed
    assert res[3] == (3, True)
    assert rl.replay(seq, n=1, step=2)[0] == (1, True)


def test_disagreeing_frames_restart_the_count_and_gaps_end_a_search():
    seq = [frame(0, slid=True), frame(2), frame(4), frame(6), frame(20), frame(22)]
    res = rl.replay(seq, n=2, step=2)
    assert res[0] == (3, True)  # slid, then two agreeing true frames
    assert res[3] is None  # a gap after t=6 ends the search before a second frame
    assert rl.replay(seq, n=1, step=2)[0] == (1, False)  # n=1 takes the slid lock


def test_summary_counts_wrong_locks():
    seq = [frame(0, slid=True), frame(2, slid=True), frame(4)]
    s = rl.summarize([seq], n=1, step=2)
    assert s["starts"] == 3 and s["locked"] == 1.0
    assert np.isclose(s["wrong_of_locks"], 2 / 3)
