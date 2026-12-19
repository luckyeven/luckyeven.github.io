"""Cross-check JS analytic IK against MuJoCo's equality constraints.

Requires Node 22+, numpy and mujoco==4.0.1. Run python3 tests/ankle-cross.py.
"""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'docs' / 'examples'))
from ankle_loop import assemble, mj, xml  # noqa: E402

JS = """
import {pose, DEG} from './docs/ankle-math.js';
import {readFileSync} from 'node:fs';

const xy=JSON.parse(readFileSync(0,'utf8'));
const rows=xy.map(([p,r])=>{
  const a=pose(p*DEG,r*DEG);
  if(!a.valid) return null;
  const reset=Math.max(...a.links.map(l=>Math.abs(l.reset)))*1000;
  return {u:a.u,G:a.G,before_mm:reset};
});
console.log(JSON.stringify(rows));
"""


def main():
    grid = [(p, r) for p in range(-50, 31) for r in range(-15, 16)]
    result = subprocess.run(['node', '--input-type=module', '-e', JS], cwd=ROOT,
                            text=True, input=json.dumps(grid), capture_output=True,
                            check=True)
    analytic = json.loads(result.stdout)
    m = mj.MjModel.from_xml_string(xml())
    count = 0
    maxima = dict(u=0., G=0., before_mm=0., after_mm=0., velocity_error_m_s=0.)
    for (p, r), reference in zip(grid, analytic, strict=True):
        try:
            _, measured = assemble(m, np.deg2rad([p, r]), [.2, -.1])
        except ValueError as exc:
            if reference is not None:
                raise AssertionError(f'MuJoCo rejected valid pose {p}, {r}') from exc
            continue
        if reference is None:
            raise AssertionError(f'JS rejected MuJoCo pose {p}, {r}')
        count += 1
        for key, limit in [('u', 1e-9), ('G', 1e-8), ('before_mm', 1e-9),
                           ('after_mm', 1e-9), ('velocity_error_m_s', 1e-12)]:
            diff = np.asarray(measured[key]) - reference.get(key, 0.)
            error = float(np.max(np.abs(diff)))
            if not error < limit:
                raise AssertionError(f'{key} at {p}, {r}: {error} >= {limit}')
            maxima[key] = max(maxima[key], error)
    if count != 2115:
        raise AssertionError(f'Unexpected number of valid poses: {count}')
    print(f'PASS | MuJoCo {mj.__version__} | {count} accepted, {len(grid)-count} rejected')
    for key, value in maxima.items():
        print(f'{key:>20}  max absolute error {value:.3e}')


if __name__ == '__main__':
    main()
