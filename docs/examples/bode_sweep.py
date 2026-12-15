"""阶梯正弦试验。运行 python bode_sweep.py 或 python bode_sweep.py record.csv。
只处理本地数据，不控制设备。输入 t_s,f_hz,command,measured 为数值，时间单位秒。
"""
import argparse
import csv
from pathlib import Path
import numpy as np


def example():
    # 纯解析稳态信号。每段六周期，叠加直流偏置与小量三次谐波。
    t0 = 0.
    for f in (1, 2, 5, 8, 10, 12, 16, 20, 25, 32, 40, 50):
        t = np.arange(round(6 * 1000 / f)) / 1000
        angle = 2 * np.pi * f * t
        H = np.exp(-2j * np.pi * f * .005) / (1 + 1j * f / 10)
        x = .3 + .1 * np.sin(angle)
        y = .28 + .1 * abs(H) * np.sin(angle + np.angle(H)) + .001 * np.sin(3*angle)
        for row in zip(t0+t, np.full(len(t), f), x, y):
            yield [float(f"{v:.10f}") for v in row]
        t0 += len(t)/1000


FIELDS = ["t_s", "f_hz", "command", "measured"]


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        if not set(FIELDS) <= set(reader.fieldnames or []):
            raise ValueError("缺少列 " + ", ".join(FIELDS))
        for row in reader:
            yield [float(row[key]) for key in FIELDS]


def fit(t, z, f):
    w = 2 * np.pi * f * t
    A = np.column_stack((np.sin(w), np.cos(w), np.ones_like(t)))
    (a, b, c), _, rank, _ = np.linalg.lstsq(A, z, rcond=None)
    if rank < 3 or np.hypot(a,b) < 1e-10:
        raise ValueError(f"{f:g} Hz 无法可靠估计幅相")
    residual = np.std(z - A @ [a,b,c])
    return complex(a,b), residual / np.std(z)


def estimate(rows):
    data = np.array(list(rows), float)
    if (data.ndim != 2 or len(data) < 2 or not np.isfinite(data).all()
            or np.any(np.diff(data[:,0]) <= 0) or np.any(data[:,1] <= 0)):
        raise ValueError("需要正频率、严格递增时间和有限数值")
    parts = np.split(data, 1+np.flatnonzero(np.diff(data[:,1])))
    if any(g[0,1] >= h[0,1] for g,h in zip(parts,parts[1:])):
        raise ValueError("频率需逐段递增，每个频点一整段")
    estimates = []
    for group in parts:
        t, freq, x, y = group.T
        f = freq[0]
        t = t - t[0]
        keep = t*f >= 2 - 1e-8
        if (keep.sum() < 30 or (t[-1]-t[keep][0])*f < 2.89
                or np.max(np.diff(t))*f > .10000001):
            raise ValueError(f"{f:g} Hz 周期不足，或最大采样间隔超过周期的 1/10")
        X, rx = fit(t[keep], x[keep], f)
        Y, ry = fit(t[keep], y[keep], f)
        H = Y / X
        estimates.append((f, 20*np.log10(abs(H)), np.angle(H), max(rx, ry)))
    results = np.array(estimates)
    results[:,2] = np.rad2deg(np.unwrap(results[:,2]))
    return results


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("file", type=Path, nargs="?")
    ap.add_argument("--save-demo", type=Path, help="把合成输入保存为新 CSV 文件")
    args = ap.parse_args()
    if args.save_demo:
        with args.save_demo.open("x", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(FIELDS)
            writer.writerows(example())
    print("Hz      dB     phase_deg   max_residual")
    for f, db, deg, r in estimate(read(args.file) if args.file else example()):
        print(f"{f:5g} {db:8.3f} {deg:10.2f} {100*r:10.2f}%")
