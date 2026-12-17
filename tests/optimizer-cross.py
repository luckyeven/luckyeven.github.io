"""python3 tests/optimizer-cross.py | Requires NumPy and Node.
Check the browser's matrix recurrence against scalar polynomials on SVD modes.
These are double-precision numerical tests, not a PyTorch or PPO benchmark.
"""
import json
from pathlib import Path
import subprocess

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
JS = """
import {readFileSync} from 'node:fs';
const src = readFileSync('docs/optimizer-math.js');
const m = await import('data:text/javascript;base64,'+src.toString('base64'));
const {matrices, jobs} = JSON.parse(readFileSync(0,'utf8'));
const results = matrices.map(x => {
  const y = {path:m.nsPath(x)};
  if (x.length === 2 && x[0].length === 2) {
    y.s = m.singular2(x);
    y.polar = m.polar2(x);
  }
  return y;
});
const traces = jobs.map(({grads,opts}) => m.trace(grads,opts));
console.log(JSON.stringify({results,traces}));
"""


def ns_svd(x, steps=5):
    u, s, vt = np.linalg.svd(x, full_matrices=False)
    z = s / max(np.linalg.norm(s), 1e-7)
    path = [(u*z) @ vt]
    for _ in range(steps):
        z = 3.4445*z - 4.775*z**3 + 2.0315*z**5
        path.append((u*z) @ vt)
    return path


def reference(grads, opts):
    method = opts['method']
    w = np.array(opts['initial'])
    lr, wd = opts['lr'], opts['decay']
    b1, b2, eps, mu = (opts[k] for k in ('beta1', 'beta2', 'eps', 'momentum'))
    history = []
    for i, raw in enumerate(grads, 1):
        g = np.array(raw)
        coupled = method in ('sgd', 'momentum', 'adam')
        history.append(g + wd*w if coupled else g)
        # Direct weighted sums, independent of the JS recursive moment update.
        powers = np.arange(i-1, -1, -1)[:, None, None]
        seq = np.array(history)
        out = {}
        factor = 1
        if method in ('adam', 'adamw'):
            m = (1-b1)*(seq * b1**powers).sum(axis=0)
            v = (1-b2)*(seq**2 * b2**powers).sum(axis=0)
            m_hat, v_hat = m/(1-b1**i), v/(1-b2**i)
            direction = m_hat/(np.sqrt(v_hat) + eps)
            out.update(m=m, v=v, mHat=m_hat, vHat=v_hat)
        elif method in ('momentum', 'muon'):
            buf = (seq * mu**powers).sum(axis=0)
            out.update(buffer=buf)
            direction = buf
            if method == 'muon':
                pre = g + mu*buf if opts['nesterov'] else buf
                direction = ns_svd(pre, opts['steps'])[-1]
                h, width = w.shape
                factor = (np.sqrt(max(h/width, 1)) if opts['scale'] == 'original'
                          else .2*np.sqrt(max(h, width)))
                out.update(pre=pre, factor=factor)
        else:
            direction = history[-1]
        next_w = (w if coupled else (1-lr*wd)*w) - lr*factor*direction
        out.update(w=next_w, delta=next_w-w, dir=direction)
        yield out
        w = next_w


def main():
    rng = np.random.default_rng(20261218)
    matrices = [np.zeros((2, 2)), np.array([[0., 3.], [2., 0.]]),
                np.array([[3., 1.], [0., 1.]]), np.diag([1., 1e-10]),
                np.eye(2)*1e-12, np.diag([2., -2.])]
    jobs = []
    for shape in [(1, 1), (2, 2), (2, 5), (5, 2), (4, 4)]:
        for _ in range(10):
            matrices.append(rng.normal(size=shape))
            matrices.append(np.outer(rng.normal(size=shape[0]), rng.normal(size=shape[1])))
        gradients = rng.normal(size=(8, *shape))
        gradients[0] = 0
        gradients[1] = np.outer(rng.normal(size=shape[0]), rng.normal(size=shape[1]))
        gradients[5] = 0
        options = dict(initial=rng.normal(size=shape).tolist(), lr=.012, decay=.03,
                       beta1=.88, beta2=.995, eps=1e-8, momentum=.93)
        methods = [dict(method=m) for m in ('sgd', 'momentum', 'adam', 'adamw')]
        methods += [dict(method='muon', nesterov=n, scale=s, steps=k)
                    for n in (True, False) for s in ('original', 'match_rms_adamw')
                    for k in (0, 1, 5)]
        for cfg in methods:
            jobs.append(dict(grads=gradients.tolist(), opts=options | cfg))

    data = dict(matrices=[x.tolist() for x in matrices], jobs=jobs)
    run = subprocess.run(['node', '--input-type=module', '-e', JS], cwd=ROOT,
                         text=True, input=json.dumps(data), capture_output=True, check=True)
    report = json.loads(run.stdout)
    errors = {}

    def check(key, actual, expected):
        a, b = np.asarray(actual), np.asarray(expected)
        np.testing.assert_allclose(a, b, atol=1e-11, rtol=2e-12, err_msg=key, equal_nan=False)
        errors[key] = max(errors.get(key, 0), np.max(np.abs(a-b)))

    for x, result in zip(matrices, report['results'], strict=True):
        check('NS path', result['path'], ns_svd(x))
        if x.shape == (2, 2):
            u, s, vt = np.linalg.svd(x, full_matrices=False)
            r = np.linalg.matrix_rank(x)
            check('singular2', result['s'], s)
            check('polar2', result['polar'], u[:, :r] @ vt[:r, :])

    count = 0
    for job, outputs in zip(jobs, report['traces'], strict=True):
        for actual, expected in zip(outputs, reference(**job), strict=True):
            for key, value in expected.items():
                check(job['opts']['method']+'.'+key, actual[key], value)
            count += 1
    print(f"PASS | {len(matrices)} matrices, {len(jobs)} trajectories, {count} steps")
    for prefix in ('NS path', 'singular2', 'polar2', 'sgd.', 'momentum.', 'adam.', 'adamw.', 'muon.'):
        error = max(v for k, v in errors.items() if k.startswith(prefix))
        print(f"{prefix.rstrip('.'):>10}  max absolute error {error:.3e}")


if __name__ == '__main__':
    main()
