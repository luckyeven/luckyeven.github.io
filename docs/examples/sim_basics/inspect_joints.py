"""在 Isaac Sim 的 Script Editor 里运行，先打开转换好的机器人 USD。"""
import omni.usd
from pxr import Usd, UsdPhysics

stage = omni.usd.get_context().get_stage()
if stage is None:
    raise RuntimeError("先在 File → Open 中打开机器人 USD")

for prim in Usd.PrimRange.Stage(stage, Usd.TraverseInstanceProxies()):
    if prim.IsA(UsdPhysics.RevoluteJoint):
        joint = UsdPhysics.RevoluteJoint(prim)
        print(prim.GetPath(), "axis:", joint.GetAxisAttr().Get())
        print("  bodies:", joint.GetBody0Rel().GetTargets(), joint.GetBody1Rel().GetTargets())
        print("  limits (deg):", joint.GetLowerLimitAttr().Get(), joint.GetUpperLimitAttr().Get())
