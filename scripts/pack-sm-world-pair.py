"""Build the B93 seven-step comparison from the public CPU Play runner.

    python scripts/pack-sm-world-pair.py ../supermimic [--check]

Use revision d7666ed and the CPU Play dependencies. This is an offline,
single-window exercise, not an optimizer resume. Only a private in-memory copy
of the 37 final biases is stepped, with no effect on the checkpoint.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import torch

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("project", type=Path)
parser.add_argument("--check", action="store_true")
options = parser.parse_args()
sys.path.insert(0, str(options.project.resolve()))
from scripts.b93_play_policy import Simulator, network

folder = options.project / "checkpoints/latest"
checkpoint = folder / "latest.pt"
digest = "d800d2f4654cb050169152f69f6b0f8544775708bc663ef80ab1378c3d878586"
if hashlib.sha256(checkpoint.read_bytes()).hexdigest() != digest:
    raise ValueError("Expected the published 482900-step checkpoint")
sim = Simulator(folder)
pt = torch.load(checkpoint, map_location="cpu", weights_only=True)
wm = pt["world_model"]
d = wm["dynamics"]
context = wm["sim_context"]
cfg = sim.cfg["runner_cfg"]["wm"]
net = network(d, "mlp.")
dt = sim.cfg["dt"]
c = (sim.steps + 1) / (2 * sim.steps)
assert dt == .02 and sim.steps == 8 and cfg["horizon"] == 8
assert pt["step"] == 482900 and sim.actor.hash == digest
assert [layer.out_features for layer in net if isinstance(layer, torch.nn.Linear)] == [512, 512, 256, 37]
np.testing.assert_allclose(d["action_scale"][0], sim.scale, atol=1e-7)
np.testing.assert_allclose(d["action_offset"][0], sim.home, atol=1e-7)

# sim_context.py: use CPU Play's actual geom friction and pelvis inertial
# position. CPU Play applies no encoder bias or domain randomization.
mu = sim.m.geom("L_FOOT_c0").friction[0]
ipos = sim.m.body("BASE_S").ipos
raw = torch.tensor([mu, *ipos, *([0.] * 31)], dtype=torch.float32)
ctx = (raw - context["mean"]) / context["scale"]


def rotation(q):
    w, x, y, z = q.unbind()
    a = 2 / q.square().sum()
    return torch.stack((
        1 - a*(y*y+z*z), a*(x*y-w*z), a*(x*z+w*y),
        a*(x*y+w*z), 1 - a*(x*x+z*z), a*(y*z-w*x),
        a*(x*z-w*y), a*(y*z+w*x), 1 - a*(x*x+y*y),
    )).view(3, 3)


def integrate(q, omega):
    # utils/helpers.py:194. Left multiplication for world angular velocity.
    x = omega * dt
    theta = (x.square().sum() + 1e-8).sqrt()
    a, b = (theta/2).cos(), (theta/2).sin() * x / theta
    out = torch.cat(((a*q[0] - b@q[1:]).view(1),
                     a*q[1:] + b*q[0] + torch.linalg.cross(b, q[1:])))
    return out / out.norm()


def state():
    pos = torch.tensor(sim.d.qpos, dtype=torch.float32)
    v = torch.tensor(sim.d.qvel, dtype=torch.float32)
    R = rotation(pos[3:7])
    # MuJoCo free-joint angular velocity already uses local coordinates.
    rep = torch.cat((pos[2:3], -R[2], R.T @ v[:3], v[3:6], pos[7:], v[6:]))
    return pos[:7], rep


def norm(x, name):
    return (x - d[name + "._mean"][0]) / (d[name + "._std"][0] + .01)


def advance(aux, rep, delta):
    # GenCoordRepresentation.apply_prediction, representations.py:418–467.
    qb = aux[3:]
    R = rotation(qb)
    v, w = rep[4:7], rep[7:10]
    dv, dw, dj = delta[:3], delta[3:6], delta[6:]
    pos = aux[:3] + dt * (R @ (v + c*dv))
    quat = integrate(qb, R @ (w + c*dw))
    nxt = rotation(quat)
    T = nxt.T @ R
    out = torch.cat((pos[2:3], -nxt[2], T @ (v + dv), T @ (w + dw),
                     rep[10:41] + dt*(rep[41:] + c*dj), rep[41:] + dj))
    return torch.cat((pos, quat)), out


# Frame 80 is the starting row of the first example in sm-iteration.js.
start = 80
sim.reset("L01")
for _ in range(start):
    sim.tick()
targets, actions = [state()], []
for _ in range(cfg["horizon"] - 1):
    sim.tick()
    actions.append(torch.tensor(sim.prev, dtype=torch.float32))
    targets.append(state())


def sample_loss(pred, truth):
    # wm_learner.py, _compute_losses. Orientation has nine projected columns.
    a, r = pred
    u, s = truth
    errors = (
        (a[:3] - u[:3]) / cfg["nominal_error_root_pose_pos"],
        (rotation(a[3:]) - rotation(u[3:])) * (.5**.5 / cfg["nominal_error_root_pose_ori"]),
        (r[10:41] - s[10:41]) / cfg["nominal_error_joint_pos"],
        (r[41:] - s[41:]) / cfg["nominal_error_joint_vel"],
    )
    return sum(e.square().sum() for e in errors) / 74


def rollout():
    aux, rep = targets[0]
    states, layers, losses = [(aux, rep)], [], []
    for k, action in enumerate(actions):
        proc = d["action_scale"][0] * action + d["action_offset"][0]
        x = torch.cat((norm(rep, "state_normalizer"), norm(proc, "action_normalizer"), ctx))
        x = x.requires_grad_(True)
        current = [x]
        for j, layer in enumerate(net):
            x = layer(x)
            if j in (2, 5, 8, 9):
                current.append(x)
        for h in current:
            h.retain_grad()
        layers.append(current)
        aux, rep = advance(aux, rep, x)
        states.append((aux, rep))
        losses.append(sample_loss(states[-1], targets[k+1]))
    return states, layers, torch.stack(losses).mean()


def pack_states(states):
    # xyz in metres, wxyz, 31 joint angles in radians.
    return [torch.cat((a, r[10:41])).detach().double().numpy().round(8).tolist() for a, r in states]


def bins(groups, gradient=False):
    result = []
    for group in groups:
        out = []
        for layer, n in zip(group, (14, 18, 18, 14, 12)):
            values = (layer.grad if gradient else layer).detach().abs()
            out.append([float(f"{g.mean().item():.5g}") for g in values.tensor_split(n)])
        result.append(out)
    return result


bias = net[-1].bias
optimizer = torch.optim.Adam([bias], lr=cfg["lr"])
original = bias.detach().clone()
before, layers, loss = rollout()
loss.backward()
norm_pre = torch.nn.utils.clip_grad_norm_([bias], 1.)
optimizer.step()
after, changed, new_loss = rollout()
assert torch.isfinite(new_loss) and new_loss.item() < loss.item()
delta_bias = (bias.detach() - original).abs()
updates = [[0.] * n for n in (14, 18, 18, 14)]
updates.append([float(f"{g.mean().item():.6g}") for g in delta_bias.tensor_split(12)])
# The fourth joint's angular-velocity increment is output 6+3.
channel = 9
result = dict(
    step=pt["step"], checkpoint=digest, clip="L01", start=start, dt=dt, lr=cfg["lr"],
    recorded=pack_states(targets), prediction=pack_states(before), updated=pack_states(after),
    forward=bins(layers), backward=bins(layers, True), recomputed=bins(changed), update=updates,
    loss=loss.item(), newLoss=new_loss.item(), gradientNorm=norm_pre.item(),
    bias=[original[channel].item(), bias[channel].item()],
)
path = Path(__file__).resolve().parents[1] / "docs/sm-world-trace.js"
source = "// Generated by scripts/pack-sm-world-pair.py, qpos = xyz + wxyz + 31 rad.\n"
source += "export const worldTrace=" + json.dumps(result, separators=(",", ":"), allow_nan=False) + ";\n"
if options.check:
    if path.read_text(encoding="utf8") != source:
        raise ValueError("World model trace changed")
else:
    path.write_text(source, encoding="utf8")
print("Loss before / after", result["loss"], result["newLoss"])
