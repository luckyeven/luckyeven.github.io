import torch

q = torch.tensor([[0.0, 0.45], [0.1, 0.50]])
dq = torch.tensor([[0.0, 0.0], [1.0, -0.5]])
phase = torch.tensor([0.0, torch.pi / 2])
rest = q.new_tensor([0.0, 0.45])
scale = q.new_tensor([0.55, 0.50])

obs = torch.cat((q - rest, dq / 5, phase.sin()[:, None], phase.cos()[:, None]), dim=-1)
actions = torch.tensor([[0.0, 0.0], [0.2, -0.2]])
targets = rest + scale * actions
print("obs", list(obs.shape), obs[0].tolist())
print("targets", list(targets.shape), [round(v.item(), 3) for v in targets[1]])
