"""Check the CPU evaluation math independently of the MuJoCo installation."""
import ast
from pathlib import Path
from types import SimpleNamespace
import math
import numpy as np

root = Path(__file__).resolve().parents[1]
for name in ["sm_reinforce", "sm_pendulum", "ppo_amp_joint", "sm_b93"]:
    code = (root / "docs" / "examples" / (name + ".py")).read_text()
    compile(code, name, "exec")

# Exercise the published function, using a synthetic 3-frame sequence with a
# known translation, angle error and alert time. It does not simulate the robot.
fn = next(x for x in ast.parse(code).body if isinstance(x, ast.FunctionDef) and x.name == "measure")
scope = {"np": np}
exec(compile(ast.Module(body=[fn], type_ignores=[]), "sm_b93.py", "exec"), scope)
ref = np.zeros((3, 38))
ref[:, 3] = 1
q = ref.copy()
q[1:, 7:] = np.radians(2.)
q[1, 2] = .30
steps = iter(q[1:])
sim = SimpleNamespace(d=SimpleNamespace(qpos=q[0]), cfg={"dt": .02}, seq={"ref": ref},
                      reset=lambda key: None, tick=lambda: next(steps))
cm, deg, alert = scope["measure"](sim, "toy")
assert math.isclose(cm, 30 / math.sqrt(3))
assert math.isclose(deg, 2 * math.sqrt(2/3))
assert math.isclose(alert, .02)
print("Project scripts compile. Comparison metrics and alert time OK.")
