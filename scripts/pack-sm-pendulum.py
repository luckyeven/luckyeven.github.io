"""Record one held-out start, before and after the CPU lesson's 40 PPO rounds."""
import json
from pathlib import Path
import sys
import torch

docs = Path(__file__).resolve().parents[1] / "docs"
out = docs / "sm-pendulum-data.js"
file = docs / "examples" / "sm_pendulum.py"
setup, evaluation, training = file.read_text().partition("print('初始平均平衡步数'")
assert evaluation
scope = {}
exec(compile(setup, str(file), "exec"), scope)


@torch.no_grad()
def trace():
    # Match evaluate()'s batch and keep the last pendulum, released at +0.25 rad.
    n = scope["N"]
    x = torch.stack([torch.linspace(-0.25, 0.25, n), torch.zeros(n)], -1)
    angles = [x[-1, 0].item()]
    for _ in range(200):
        x, _, done = scope["step"](x, scope["actor"](x))
        angles.append(round(x[-1, 0].item(), 7))
        if done[-1]:
            break
    return angles


before = trace()
exec(compile(evaluation + training, str(file), "exec"), scope)
after = trace()
assert abs(before[-1]) >= 0.5 and len(after) == 201 and max(map(abs, after)) < 0.5
report = {"before": before, "after": after}
payload = "// Angles in radians. Run scripts/pack-sm-pendulum.py with PyTorch 2.5.1 CPU.\n"
payload += "export const traces=" + json.dumps(report, separators=(",", ":")) + ";\n"
if "--check" in sys.argv:
    assert out.read_text() == payload
else:
    out.write_text(payload)
print("Recorded transitions", len(before)-1, len(after)-1)
