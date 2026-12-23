"""Record L01 Actor activations and local derivatives of a[3], without training.

Run: python scripts/pack-sm-layers.py ../supermimic [--check]
Requires the same revision and CPU Play environment as pack-sm-cycle.py.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import torch

args = argparse.ArgumentParser(description=__doc__)
args.add_argument("project", type=Path)
args.add_argument("--check", action="store_true")
options = args.parse_args()
sys.path.insert(0, str(options.project.resolve()))
from scripts.b93_play_policy import Simulator

path = options.project / "checkpoints/latest"
digest = "584d63a17f75fcaba5e5f2b51b5f13dbc63ac3ba6868cb4497ba578e1ff69ee8"
if hashlib.sha256((path / "latest.pt").read_bytes()).hexdigest() != digest:
    raise ValueError("Expected the 674200-step course checkpoint")
sim = Simulator(path)
sim.reset("L01")
actor = sim.actor
knee = sim.cfg["joints"].index("left_knee_pitch")
if actor.hash != digest or actor.step != 674200 or knee != 3:
    raise ValueError("Unexpected Actor version or joint order")
knee_input = 32 + 10 + knee
bins = [[20, 24, 20, 16, 12], [20, 24, 20, 16, 31]]


def execute(net, x, encoder):
    """Keep signed activations, preactivations and the argument of each GELU."""
    x.retain_grad()
    rows = [dict(value=x)]
    for i in (0, 3, 6, 9):
        layer = net[i]
        u = layer(x)
        u.retain_grad()
        row = dict(linear=u, bias=layer.bias, weight=layer.weight)
        if i < 9:
            row["norm"] = net[i + 1](u)
            x = net[i + 2](row["norm"])
        else:
            x = u.tanh() if encoder else u
        x.retain_grad()
        rows.append(dict(row, value=x))
    return rows


def measure(delta):
    # Perturb only the observed knee angle before Play computes its normalizer.
    # Neither the reference motion nor the other observations are changed.
    feeds = {}

    def capture(layer, inputs):
        feeds[layer] = inputs[0].detach()

    state = SimpleNamespace(qpos=sim.d.qpos.copy(), qvel=sim.d.qvel)
    state.qpos[7 + knee] += delta
    with actor.enc.register_forward_pre_hook(capture), actor.dec.register_forward_pre_hook(capture):
        expected = actor(state, sim.seq, sim.t, sim.prev)
    actor.enc.zero_grad(set_to_none=True)
    actor.dec.zero_grad(set_to_none=True)
    enc = execute(actor.enc, feeds[actor.enc].clone().requires_grad_(), True)
    features = torch.cat([enc[-1]["value"], feeds[actor.dec][:, 32:].clone()], dim=1)
    torch.testing.assert_close(features, feeds[actor.dec], rtol=0, atol=0)
    dec = execute(actor.dec, features, False)
    action = dec[-1]["value"]
    np.testing.assert_array_equal(action.detach().numpy()[0], expected)
    action[0, knee].backward()
    return [enc, dec]


def groups(width, n):
    if width == 135:
        return np.array_split(np.arange(32), 4) + np.array_split(np.arange(32, 135), n - 4)
    return np.array_split(np.arange(width), n)


def layout(stack, counts):
    # Fix representatives across all three inputs using the largest |gradient|
    # per group at delta=0. Reserve the actual observed knee for its input group.
    result = []
    for row, n in zip(stack, counts):
        score = row["value"].grad[0].abs().numpy()
        width = score.size
        members = groups(width, n)
        indices = [knee_input if width == 135 and knee_input in g
                   else int(g[score[g].argmax()]) for g in members]
        spec = dict(dim=width, ids=indices, first=[int(g[0]) for g in members])
        if result:
            spec["bias"] = row["bias"].detach().numpy()[indices]
            w = row["weight"].detach().numpy()
            spec["weights"] = w[np.ix_(indices, result[-1]["ids"])].T
        result.append(spec)
    return result


def stats(values, members):
    x = values.detach()[0].abs().numpy()
    return dict(nodes=np.array([x[g].mean() for g in members]), m=x.mean(),
                peak=int(x.argmax()), pv=x.max())


def strengths(matrix, source, dest):
    # Relative mean magnitudes are for rendering only. Each pair of base-36
    # characters represents one integer brightness, in source-major order.
    a = np.array([[matrix[np.ix_(t, s)].mean() for t in dest] for s in source])
    levels = np.rint(1000 * a / a.max()).astype(int) if a.max() else np.zeros_like(a, int)
    return "".join(np.base_repr(x, base=36).zfill(2) for x in levels.ravel())


def snapshot(stack, shape):
    result = []
    for j, (row, spec) in enumerate(zip(stack, shape)):
        ids = spec["ids"]
        members = groups(spec["dim"], len(ids))
        h = row["value"]
        frame = dict(value=h.detach().numpy()[0, ids], grad=h.grad.numpy()[0, ids],
                     modes=[stats(h, members), stats(h.grad, members)])
        if j:
            u = row["linear"]
            frame["linear"] = u.detach().numpy()[0, ids]
            frame["dlinear"] = u.grad.numpy()[0, ids]
            if "norm" in row:
                frame["norm"] = row["norm"].detach().numpy()[0, ids]
            w = row["weight"]
            x = stack[j - 1]["value"].detach().numpy()[0]
            du = u.grad.numpy()[0]
            # One sample gives an exact outer product, used to reconstruct all
            # displayed parameter derivatives on demand in the browser.
            np.testing.assert_array_equal(w.grad.numpy(), du[:, None] * x[None, :])
            matrix = w.detach().abs().numpy()
            frame["modes"][0]["edges"] = strengths(matrix * np.abs(x)[None, :], prev, members)
            frame["modes"][1]["edges"] = strengths(matrix * np.abs(du)[:, None], prev, members)
        result.append(frame)
        prev = members
    return result


def serial(obj):
    # Nine significant digits recover every finite float32 exactly via fround.
    if isinstance(obj, np.ndarray):
        return [serial(x) for x in obj]
    if isinstance(obj, np.floating):
        return float(format(obj, ".9g"))
    return obj


shapes = []
frames = []
for delta in (0., -.1, .1):
    model = measure(delta)
    if not shapes:
        shapes = [layout(net, counts) for net, counts in zip(model, bins)]
    frames.append([snapshot(net, shape) for net, shape in zip(model, shapes)])

output = Path(__file__).resolve().parents[1] / "docs/sm-layers-data.js"
text = """// Generated by scripts/pack-sm-layers.py on the 674200-step Actor, L01 frame 0.
// Nodes aggregate channels. Representatives and their derivatives are individual float32 values.
"""
for key, value in [("shapes", shapes), ("frames", frames)]:
    text += "const " + key + "=" + json.dumps(value, separators=(",", ":"), default=serial, allow_nan=False) + ";\n"
text += """
const f32=Math.fround;
export function layersFor(delta=0){
 const frame=frames[[0,-.1,.1].indexOf(delta)];
 if(!frame)throw RangeError('左膝观测偏移应取 −0.10、0 或 +0.10 rad。');
 return frame.map((net,n)=>{
  const modes=[[],[]];
  net.forEach((row,j)=>{
   const {dim,ids,first,bias,weights}=shapes[n][j];
   const rep=ids.map((index,k)=>{
    const info={index,first:first[k],last:(first[k+1]??dim)-1,
     value:f32(row.value[k]),grad:f32(row.grad[k])};
    if(j){
     info.bias=f32(bias[k]);info.linear=f32(row.linear[k]);info.dlinear=f32(row.dlinear[k]);
     if(row.norm)info.norm=f32(row.norm[k]);
    }
    return info;
   });
   const layer={dim,rep};
   if(j){
    layer.weights=weights.map(r=>r.map(f32));
    layer.dWeights=modes[0][j-1].rep.map(src=>rep.map(dst=>f32(src.value*dst.dlinear)));
   }
   row.modes.forEach(({nodes,m,peak,pv,edges},mode)=>{
    const state={...layer,nodes:nodes.map(f32),m:f32(m),peak,pv:f32(pv)};
    if(j)state.edges=weights.map((r,i)=>r.map((_,k)=>{
     const p=2*(i*ids.length+k);
     return parseInt(edges.slice(p,p+2),36);
    }));
    modes[mode].push(state);
   });
  });
  return modes;
 });
}
"""
if options.check:
    if output.read_text(encoding="utf8") != text:
        raise ValueError("Actor traces differ from Play")
else:
    output.write_text(text, encoding="utf8")
