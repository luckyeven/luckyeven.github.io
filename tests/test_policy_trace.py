"""python3 tests/test_policy_trace.py. Requires NumPy. PyTorch check is optional."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import unittest

import numpy as np

EXAMPLES = Path(__file__).resolve().parents[1] / "docs" / "examples"
sys.path.insert(0, str(EXAMPLES))
import policy_trace as p


class PolicyTraceTest(unittest.TestCase):
    def test_projection_and_relative_angles(self):
        q = np.stack([p.Q0, p.Q0 + 0.3])
        zeros = np.zeros_like(q)
        w = np.zeros((2, 3))
        cmd = np.array([[0.8, 0.1, 0.3], [0, 0, 0.6]])
        obs = p.observe(q, zeros, zeros, w, np.deg2rad([0, 90]), np.deg2rad([90, 0]), cmd)
        np.testing.assert_allclose(obs["gravity"], [[1, 0, 0], [0, -1, 0]], atol=1e-14)
        np.testing.assert_allclose(obs["pos"][0], 0)
        np.testing.assert_allclose(obs["pos"][1], 0.3)
        np.testing.assert_array_equal(obs["command"], cmd)
        np.testing.assert_array_equal(obs["omega"], w)

    def test_field_first_history_with_partial_reset(self):
        # Each value identifies its environment, time, field and component.
        keys = ("omega", "gravity", "command", "pos", "vel", "last")
        widths = (3, 3, 3, 29, 29, 29)
        history = None
        for t in range(5):
            frame = {key: np.arange(2)[:, None]*10000 + t*1000 + f*100 + np.arange(d)
                     for f, (key, d) in enumerate(zip(keys, widths))}
            history = p.push(history, frame, 3, reset=np.array([False, t == 3]))
        x = p.flatten(history)
        self.assertEqual(x.shape, (2, 288))
        for b, times in enumerate(([2, 3, 4], [3, 3, 4])):
            expected = [b*10000 + t*1000 + f*100 + k for f, d in enumerate(widths)
                        for t in times for k in range(d)]
            np.testing.assert_array_equal(x[b], expected)

    def test_nonfinite_and_bad_width(self):
        for command in (np.array([[0, np.nan, 0]]), np.zeros((1, 2))):
            frame = {k: np.zeros((1, d)) for k, d in p.FIELDS.items()}
            frame["command"] = command
            with self.assertRaisesRegex(ValueError, "command"):
                p.push(None, frame, 8)

    def test_observation_to_action_feedback(self):
        for H, cmd, pos, vel, last, expected in [(8, 69, 284, 516, 748, 0.51716026),
                                                 (3, 24, 94, 181, 268, 0.46742490)]:
            first, second = p.rollout(H, steps=2)
            x = first["x"]
            self.assertEqual(x.shape, (96 * H,))
            np.testing.assert_allclose(x[cmd:cmd+3], [0.8, 0.1, 0.3])
            np.testing.assert_allclose(x[[pos, vel, last]], [0.2, -0.5, 0])
            np.testing.assert_allclose(x[pos-29], 0.2)
            self.assertAlmostEqual(first["raw"][9], expected, places=7)
            self.assertAlmostEqual(second["x"][pos-29], 0.2)
            self.assertAlmostEqual(second["x"][pos], first["q_next"][9] - 0.4)
            self.assertAlmostEqual(second["x"][vel], first["dq_next"][9])
            np.testing.assert_allclose(second["x"][-29:], first["action"])

    def test_batch_rows_and_elu(self):
        np.testing.assert_allclose(p.elu(np.array([-1, 0, 2])), [np.exp(-1)-1, 0, 2])
        x = np.random.default_rng(42).normal(size=(2, 288))
        layers = p.make_actor(3)
        batch = p.forward(x, layers)
        for i in range(2):
            row = p.forward(x[i:i+1], layers)
            for key in batch:
                np.testing.assert_allclose(batch[key][i], row[key][0], atol=1e-12, rtol=1e-12)

    def test_pd_substeps_and_limits(self):
        raw = np.full((1, 29), 2.0)
        q = p.Q0[None, :] - 0.5
        out = p.simulate(q, np.zeros_like(q), raw)
        np.testing.assert_allclose(out["action"], 1)
        np.testing.assert_allclose(out["target"], p.Q0[None, :] + 0.25)
        np.testing.assert_allclose(out["tau"], 20)
        # Four saturated updates, 0.4 rad/s each. Semi-implicit sum = 0.005*(0.4+0.8+1.2+1.6).
        np.testing.assert_allclose(out["dq_next"], 1.6)
        np.testing.assert_allclose(out["q_next"], q + 0.02)
        default = next(p.rollout())
        self.assertAlmostEqual(default["tau"][9], -4.15679472, places=7)
        self.assertAlmostEqual(default["q_next"][9], 0.58632569, places=7)

    def test_cli_json(self):
        command = [sys.executable, str(EXAMPLES / "policy_trace.py"),
                   "--history", "3", "--steps", "2", "--json"]
        records = json.loads(subprocess.check_output(command, text=True))
        self.assertEqual(len(records), 2)
        shapes = dict(x=288, z=512, h1=512, h2=256, h3=128, raw=29, action=29,
                      target=29, tau=29, q_next=29, dq_next=29)
        for record in records:
            self.assertEqual(record.keys(), shapes.keys())
            for name, width in shapes.items():
                self.assertEqual(np.shape(record[name]), (width,))
                self.assertTrue(np.isfinite(record[name]).all())

    @unittest.skipUnless(importlib.util.find_spec("torch"), "PyTorch is optional")
    def test_torch_forward(self):
        for H in (3, 8):
            list(p.rollout(H, steps=2, verify=True))


if __name__ == "__main__":
    unittest.main()
