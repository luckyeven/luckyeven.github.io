"""Run python3 tests/test_ankle_loop.py with mujoco==4.0.1 and NumPy."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import mujoco as mj
import numpy as np

EXAMPLES = Path(__file__).resolve().parents[1] / "docs" / "examples"
sys.path.insert(0, str(EXAMPLES))
import ankle_loop as ankle


class AnkleTest(unittest.TestCase):
    def setUp(self):
        self.m = mj.MjModel.from_xml_string(ankle.xml())

    def test_neutral(self):
        self.assertEqual((self.m.nv, self.m.neq, self.m.ntendon, self.m.nu), (4, 2, 6, 2))
        d, state = ankle.assemble(self.m, [0, 0], [0, 0])
        np.testing.assert_allclose(self.m.tendon_length0[:2], [.15714, .221671], atol=4e-7)
        np.testing.assert_allclose(d.qpos, 0, atol=1e-13)
        np.testing.assert_allclose(d.qvel, 0, atol=1e-13)
        self.assertLess(state["before_mm"], 1e-10)
        self.assertEqual(self.m.opt.integrator, mj.mjtIntegrator.mjINT_DISCRETE)

    def test_velocity_and_site_closure(self):
        d, s = ankle.assemble(self.m, np.deg2rad([-20, 8]), [.2, -.1])
        self.assertAlmostEqual(s["before_mm"], 10.046942, places=5)
        self.assertLess(s["after_mm"], 1e-9)
        self.assertLess(s["velocity_error_m_s"], 1e-12)
        np.testing.assert_allclose(s["u"], [.6061735083, -.3751942523], atol=1e-9)
        for i, tag in enumerate(ankle.AB):
            delta = d.site("tip"+tag).xpos - d.site("anchor"+tag).xpos
            self.assertAlmostEqual(np.linalg.norm(delta), self.m.tendon_length0[i], places=12)
            # Independent rate check via both site Jacobians.
            j_tip = np.zeros((3, self.m.nv))
            j_foot = np.zeros_like(j_tip)
            mj.mj_jacSite(self.m, d, j_tip, None, self.m.site("tip"+tag).id)
            mj.mj_jacSite(self.m, d, j_foot, None, self.m.site("anchor"+tag).id)
            self.assertAlmostEqual(delta @ (j_tip - j_foot) @ d.qvel, 0, places=12)

    def test_jacobian_finite_differences_and_power(self):
        def u_at(x):
            return np.array(ankle.assemble(self.m, x, [0, 0])[1]["u"])

        dx = [.19, -.34]
        torque = np.array([10., -7.])
        h = 1e-6
        for x in np.deg2rad([[-40, 10], [-20, 8], [0, 0], [10, -14], [28, .5]]):
            _, s = ankle.assemble(self.m, x, dx)
            G = np.array(s["G"])
            fd = np.column_stack([(u_at(x+h*b) - u_at(x-h*b))/(2*h) for b in np.eye(2)])
            np.testing.assert_allclose(G, fd, atol=1e-7, rtol=1e-7)
            self.assertAlmostEqual(torque @ s["du"], (G.T @ torque) @ dx, places=11)

    def test_input_and_limits(self):
        for x in (np.deg2rad([25, 12]), np.deg2rad([-46, -12]), [0, .27]):
            with self.assertRaisesRegex(ValueError, "挡块"):
                ankle.assemble(self.m, x, [0, 0])
        # Four corner inequalities alone do not check the motor B angle.
        with self.assertRaisesRegex(ValueError, "转角"):
            ankle.assemble(self.m, np.deg2rad([30, 0]), [0, 0])
        for v in ([np.inf, 0], [0, np.nan], [0], [0, 0, 0]):
            with self.assertRaises(ValueError):
                ankle.assemble(self.m, [0, 0], v)
            with self.assertRaises(ValueError):
                ankle.assemble(self.m, v, [0, 0])

    def test_zero_moment_arm(self):
        # Place tip A exactly on its own axis. Its rod no longer constrains u_A.
        model = mj.MjModel.from_xml_string(ankle.xml().replace(
            'name="tipA" pos="0 .016626 -.0035474"', 'name="tipA" pos="0 0 0"'))
        with self.assertRaisesRegex(ValueError, "力臂"):
            ankle.assemble(model, [0, 0], [0, 0])

    def test_command_and_export(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "test.xml"
            run = subprocess.run([sys.executable, str(EXAMPLES / "ankle_loop.py"),
                                  "--pitch", "-20", "--roll", "8", "--json", "--xml", str(path)],
                                 check=True, text=True, capture_output=True)
            result = json.loads(run.stdout)
            self.assertLess(result["after_mm"], 1e-9)
            self.assertLess(result["peak_mm"], .01)  # Only for this 200 ms experiment.
            self.assertEqual(mj.MjModel.from_xml_path(str(path)).neq, 2)


if __name__ == "__main__":
    unittest.main()
