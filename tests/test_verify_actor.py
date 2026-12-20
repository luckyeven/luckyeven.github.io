"""Run python3 tests/test_verify_actor.py with NumPy.

Set VERIFY_ACTOR_EXPORT=1 with the full lesson dependencies to test ONNX as well.
"""
import contextlib
import io
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

import numpy as np

DOCS = Path(__file__).resolve().parents[1]/"docs"
sys.path.insert(0, str(DOCS/"examples"))
import verify_actor as v


class ActorTest(unittest.TestCase):
    def test_input(self):
        frames = list(v.observations())
        self.assertEqual(len(frames), 64)
        self.assertEqual(v.INPUT, (1, 380))
        for i, obs in enumerate(frames):
            v.check("obs", obs, v.INPUT, i)
            if i:
                np.testing.assert_array_equal(frames[i-1][:,76:], obs[:,:-76])
        repeated = frames[0].reshape(5,76)
        np.testing.assert_array_equal(repeated, np.tile(repeated[0], (5,1)))
        frames[1][0,50] = np.nan
        with self.assertRaisesRegex(ValueError, r"帧 1 .*obs\[0,50\]"):
            v.check("obs", frames[1], v.INPUT, 1)

    def test_tolerance_and_first_bad_joint(self):
        ref = np.zeros((1,23), np.float32)
        ref[0,3] = .8
        self.assertEqual(v.compare(ref, ref.copy(), 7), 0.)
        self.assertGreater(v.compare(ref, ref+np.float32(9e-6), 7), 0.)
        actual = ref.copy()
        actual[0,3] = .80008
        v.compare(ref, actual, 7)
        actual[0,3] = .8002
        actual[0,9] = .1
        with self.assertRaisesRegex(ValueError, "帧 7 .*关节 3"):
            v.compare(ref, actual, 7)
        for x in (actual.ravel(), ref.astype(np.float64), ref[0,0]):
            with self.assertRaisesRegex(ValueError, "需要"):
                v.compare(ref, x, 7)

    def test_nonfinite(self):
        good = np.zeros((1,23), np.float32)
        for x in (np.nan,np.inf,-np.inf):
            bad = good.copy()
            bad[0,12] = x
            for a, b in ((good,bad),(bad,good),(bad,bad)):
                with self.assertRaisesRegex(ValueError, r"帧 20 .*\[0,12\]"):
                    v.compare(a,b,20)

    def test_article(self):
        lessons = json.loads((DOCS/"deployment-course.json").read_text(encoding="utf-8"))
        snippet = next(r for r in lessons if r["id"]=="export-policy")["code"]["sample"]
        with contextlib.redirect_stdout(io.StringIO()) as captured:
            exec(snippet, {})
        lines = captured.getvalue().splitlines()
        self.assertEqual(lines[0], "通过")
        self.assertIn("关节 3 非有限", lines[1])
        self.assertIn("关节 3 误差越界", lines[2])

    @unittest.skipUnless(os.getenv("VERIFY_ACTOR_EXPORT")=="1",
                         "需设置 VERIFY_ACTOR_EXPORT=1 并安装完整依赖")
    def test_export_and_bad_frames(self):
        with TemporaryDirectory() as folder:
            path = Path(folder)/'actor.onnx'
            err, err_q = v.export_and_verify(path)
            self.assertLessEqual(err, 1.1e-4)
            self.assertLessEqual(err_q, 7.5e-5)
            self.assertGreater(path.stat().st_size, 0)
            for mode in ("nan","swap"):
                bad = Path(folder)/(mode+'.onnx')
                with self.assertRaisesRegex(ValueError, "帧 7"):
                    v.export_and_verify(bad, mode)
                self.assertFalse(bad.exists())


if __name__ == "__main__":
    unittest.main()
