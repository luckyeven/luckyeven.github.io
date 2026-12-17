"""Cross-check the exact browser module with SciPy and Node 18+.
Run from the repository root with python3 tests/imu-scipy.py.
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation, Slerp

ROOT = Path(__file__).resolve().parents[1]
N = 128
rng = np.random.default_rng(20261217)
rpy = rng.uniform(-1, 1, (N, 3)) * [np.pi, 1.5, np.pi]
omega = rng.normal(0, 1, (N, 3))
target = Rotation.random(N, random_state=rng)
current = Rotation.from_euler("ZYX", rpy[:, ::-1])
samples = np.column_stack((rpy, omega, target.as_quat()))
# Load the source directly so this works even without package.json.
js = """
import {readFileSync} from 'node:fs';
const code=readFileSync('docs/imu-math.js');
const Q=await import('data:text/javascript;base64,'+code.toString('base64'));
const data=JSON.parse(readFileSync(0,'utf8'));
const output=data.map(row=>{
  const a=Q.fromRPY(...row.slice(0,3));
  const w=row.slice(3,6);
  const b=Q.reorder(row.slice(6),'xyzw','wxyz');
  return {
    matrix:Q.toMatrix(a), rotate:Q.rotate(a,w), rpy:Q.toRPY(a),
    gravity:Q.gravityBody(a), log:Q.logMap(a), angle:Q.angularDistance(a,b),
    relative:Q.toMatrix(Q.relative(a,b)),
    body:Q.toMatrix(Q.integrate(a,w,.005,'body')),
    world:Q.toMatrix(Q.integrate(a,w,.005,'world')),
    slerp:Q.toMatrix(Q.slerp(a,b,.37))
  };
});
console.log(JSON.stringify(output));
"""
run = subprocess.run(
    ["node", "--input-type=module", "-e", js],
    cwd=ROOT, text=True, input=json.dumps(samples.tolist()),
    capture_output=True, check=True,
)
result = json.loads(run.stdout)
delta = Rotation.from_rotvec(omega * .005)
relative = current.inv() * target
expected = {
    "matrix": current.as_matrix(),
    "rotate": current.apply(omega),
    "rpy": current.as_euler("ZYX")[:, ::-1],
    "gravity": current.inv().apply([0, 0, -1]),
    "log": current.as_rotvec(),
    "angle": relative.magnitude(),
    "relative": relative.as_matrix(),
    "body": (current * delta).as_matrix(),
    "world": (delta * current).as_matrix(),
    "slerp": np.array([
        Slerp([0, 1], Rotation.concatenate([a, b]))(.37).as_matrix()
        for a, b in zip(current, target)
    ]),
}
for name, truth in expected.items():
    actual = np.array([row[name] for row in result])
    np.testing.assert_allclose(actual, truth, rtol=0, atol=2e-12)
    print(f"{name:>9}   max absolute error {np.max(np.abs(actual - truth)):.3g}")
print(f"PASS   {N} poses × {len(expected)} independent checks")
