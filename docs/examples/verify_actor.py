"""离线验证合成 Actor。仅使用合成观测和权重，不连接设备。

python3 -m pip install numpy
python3 verify_actor.py --self-test

下面是完整对照实验的实测版本，建议在单独的 Python 3.12 环境运行。
python3 -m pip install torch==2.9.1 onnx==1.19.1 onnxruntime==1.23.2 onnxscript==0.5.6 onnx_ir==0.1.12
python3 verify_actor.py --export lesson.onnx
python3 verify_actor.py --export faulty.onnx --inject nan

第三条命令应以非零状态退出，不保存失败模型。单输入、单输出、固定
batch=1 的前馈网络。所有错误位置从 0 开始计数。
"""
import argparse
from pathlib import Path

import numpy as np


N = 23
H = 5
FRAME = 3 + 3 + 3 * N + 1
INPUT = (1, H * FRAME)
OUTPUT = (1, N)
RTOL, ATOL = 1e-4, 1e-5


def check(name, arr, shape, frame):
    """形状与类型按约定检查。禁止靠广播或类型转换掩盖错误。"""
    if not isinstance(arr, np.ndarray) or arr.shape != shape or arr.dtype != np.float32:
        got = (arr.shape, arr.dtype) if isinstance(arr, np.ndarray) else type(arr)
        raise ValueError(f"帧 {frame} · {name} 需要 {shape} float32，得到 {got}")
    bad = np.argwhere(~np.isfinite(arr))
    if bad.size:
        i, j = bad[0]
        raise ValueError(f"帧 {frame} · {name}[{i},{j}] 为 {arr[i,j]}，停止比较")


def compare(reference, actual, frame, label="动作"):
    check("PyTorch " + label, reference, OUTPUT, frame)
    check("ORT " + label, actual, OUTPUT, frame)
    # 误差界以 reference 为基准，零值附近主要靠绝对容差。
    a = actual.astype(np.float64)
    b = reference.astype(np.float64)
    diff = np.abs(a - b)
    bound = ATOL + RTOL * np.abs(b)
    bad = np.argwhere(diff > bound)
    if bad.size:
        i, j = bad[0]
        raise ValueError(f"帧 {frame} · {label} · 关节 {j}，PyTorch={b[i,j]:.7g}，"
                         f"ORT={a[i,j]:.7g}，误差 {diff[i,j]:.3g} 超过 {bound[i,j]:.3g}")
    return float(diff.max())


def observations(count=64):
    """固定的输入轨迹。每拍 20 ms，整帧从旧到新拼接，首拍重复填满历史。"""
    history = []
    for k in range(count):
        angle = 2*np.pi*k/50
        roll = .05*np.sin(angle)
        omega = [2*np.pi*.05*np.cos(angle), 0, 0]
        gravity = [0, -np.sin(roll), -np.cos(roll)]
        phase = angle + np.arange(N)*.17
        q = .12*np.sin(phase)
        dq = 2*np.pi*.12*np.cos(phase)
        # 这组“上一拍动作”来自合成日志，与网络反馈无关。
        last = .4*np.sin(phase - 2*np.pi/50) if k else np.zeros(N)
        row = np.concatenate((omega, gravity, q, dq, last, [(k % 50)/50])).astype(np.float32)
        history = history[1:] + [row] if history else [row]*H
        yield np.concatenate(history)[None, :]


def self_test():
    """无需模型。给对照代码喂入已知样本，确认坏帧会被拒绝。"""
    x = next(observations())
    check("obs", x, INPUT, 0)
    ref = np.zeros(OUTPUT, dtype=np.float32)
    compare(ref, ref.copy(), 0)
    wrong = ref.copy()
    wrong[0, 3] = .01
    cases = [(ref, wrong), (ref, ref.ravel()), (ref, ref.astype(np.float64))]
    for value in (np.nan, np.inf, -np.inf):
        corrupt = ref.copy()
        corrupt[0, 3] = value
        cases.extend([(corrupt, corrupt.copy()), (ref, corrupt)])
    for expected, measured in cases:
        try:
            compare(expected, measured, 7)
        except ValueError:
            continue
        raise AssertionError("验证器错误地放行了异常输出")
    print(f"验证器自测通过，正常输出通过，{len(cases)} 组异常输出均被拒绝。未运行推理。")


def export_and_verify(path, inject=None):
    import onnx
    import onnxruntime as ort
    import torch

    torch.manual_seed(17)
    actor = torch.nn.Sequential(
        torch.nn.Linear(INPUT[1], 32), torch.nn.Tanh(),
        torch.nn.Linear(32, N), torch.nn.Tanh()
    ).eval()
    sample = next(observations())
    check("obs", sample, INPUT, 0)
    program = torch.onnx.export(
        actor, (torch.from_numpy(sample),), dynamo=True, opset_version=18,
        input_names=["obs"], output_names=["action"], external_data=False, verbose=False
    )
    model = program.model_proto
    onnx.checker.check_model(model)
    payload = model.SerializeToString()
    session = ort.InferenceSession(payload, providers=["CPUExecutionProvider"])
    for ports, name, shape in [(session.get_inputs(), "obs", INPUT),
                               (session.get_outputs(), "action", OUTPUT)]:
        if (len(ports) != 1 or ports[0].name != name or ports[0].type != "tensor(float)"
                or tuple(ports[0].shape) != shape):
            raise ValueError(f"接口不符合约定，预期单个 {name}，{shape}，float32")

    peak, peak_q = 0., 0.
    # 两侧共用假定的默认角和缩放。实机部署应各自读取配置，另核对顺序和限位。
    q0 = np.zeros(OUTPUT, np.float32)
    q0[0, [3, 9]] = .4
    scale = np.float32(.25)
    with torch.inference_mode():
        for k, obs in enumerate(observations()):
            check("obs", obs, INPUT, k)
            expected = actor(torch.from_numpy(obs)).cpu().numpy()
            actual = session.run(["action"], {"obs": obs})[0]
            if k == 7 and inject == "nan":
                # 两侧同位置的 NaN 也必须报错。
                expected[0, 3] = actual[0, 3] = np.nan
            if k == 7 and inject == "swap":
                actual[:, [3, 9]] = actual[:, [9, 3]]
            peak = max(peak, compare(expected, actual, k))
            peak_q = max(peak_q, compare(q0+scale*expected, q0+scale*actual, k, "目标角"))
    with path.open("xb") as file:  # 不覆盖已有文件，只保存通过上述检查的合成模型。
        file.write(payload)
    print(f"{k+1} 帧对照通过。最大动作差 {peak:.3g}，最大目标角差 {peak_q:.3g} rad。")
    print(f"已保存教学模型 {path}。离线数值对照不验证稳定性或安全性。")
    return peak, peak_q


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--self-test", action="store_true", help="仅需 NumPy，不运行模型")
    mode.add_argument("--export", type=Path, help="导出并校验合成网络，指定新文件名")
    parser.add_argument("--inject", choices=["nan", "swap"], help="第 7 帧注入错误，应验证失败")
    args = parser.parse_args()
    if args.inject and not args.export:
        parser.error("--inject 需配合 --export 使用")
    try:
        if args.export:
            export_and_verify(args.export, args.inject)
        else:
            self_test()
    except (ValueError, OSError, ImportError) as exc:
        parser.exit(1, f"未通过 · {exc}\n")
