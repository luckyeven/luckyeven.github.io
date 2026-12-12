"""按工况复算行走日志。无参数时用内置合成例子，也可传入自己的 CSV。"""
import argparse
import csv
import math
from collections import defaultdict
from pathlib import Path

FIELDS = ("episode", "t", "cx", "cy", "cw", "vx", "vy", "w", "left", "right",
          "slip_l", "slip_r", "fall")


def mode(cx, cy, cw):
    if math.hypot(cx, cy) < 0.05:
        return "站立" if abs(cw) < 0.10 else "原地转向"
    if abs(cw) >= 0.10:
        return "边走边转"
    if abs(cy) > abs(cx):
        return "左移" if cy > 0 else "右移"
    return "前进" if cx > 0 else "后退"


def demo():
    # 50 Hz。例子特意保留了原地转向响应不足和后退摔倒。
    for episode, (cx, cy, cw) in enumerate([
        (0, 0, 0), (0.5, 0, 0), (0, 0, 0.6), (0, -0.3, 0), (-0.2, 0, 0)
    ]):
        for k in range(50):
            phase = k % 25
            stand = episode == 0
            left = int(stand or phase < 15)
            right = int(stand or phase >= 12 or phase < 2)
            yield [episode, k / 50, cx, cy, cw, 0.9 * cx, 0.9 * cy, 0.25 * cw,
                   left, right, 0.01 if left else 0.8, 0.02 if right else 0.8,
                   int(episode == 4 and k == 49)]


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = set(FIELDS) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"CSV 缺少字段 {sorted(missing)}")
        for row in reader:
            yield [row[key] for key in FIELDS]


def evaluate(rows):
    segments = defaultdict(list)
    previous = {}
    for line, row in enumerate(rows, 2):
        episode = str(row[0]).strip()
        t, cx, cy, cw, vx, vy, w, left, right, sl, sr, fall = map(float, row[1:])
        if not episode or not all(math.isfinite(float(v)) for v in row[1:]):
            raise ValueError(f"第 {line} 行有空回合名或非有限值")
        if any(v not in (0, 1) for v in (left, right, fall)) or min(sl, sr) < 0:
            raise ValueError(f"第 {line} 行接触、跌倒标志或滑速有误")
        if episode in previous:
            last_t, ended = previous[episode]
            if ended or t <= last_t:
                raise ValueError(f"第 {line} 行时间倒退或跌倒后未换回合")
        previous[episode] = t, fall
        group = mode(cx, cy, cw)
        segments[group].append((episode, (vx-cx)**2 + (vy-cy)**2, (w-cw)**2,
                                left*sl + right*sr, left + right, left != right, fall))
    if not segments:
        raise ValueError("没有数据行")
    for group, frames in segments.items():
        ids, xy, yaw, motion, contacts, single, falls = zip(*frames)
        n = len(frames)
        slip = sum(motion) / sum(contacts) if sum(contacts) else None
        yield (group, n, math.sqrt(sum(xy)/n), math.sqrt(sum(yaw)/n),
               slip, sum(single)/n, int(sum(falls)), len(set(ids)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, nargs="?")
    parser.add_argument("--demo-csv", type=Path, help="把合成示例另存为新文件")
    args = parser.parse_args()
    if args.demo_csv:
        with args.demo_csv.open("x", encoding="utf-8", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(FIELDS)
            writer.writerows(demo())
    print("工况 帧数 平移RMSE(m/s) 偏航RMSE(rad/s) 触地滑速(m/s) 单支撑占比 跌倒数/涉及回合")
    for group, n, xy, yaw, slip, single, falls, count in evaluate(read_csv(args.csv) if args.csv else demo()):
        speed = "无接触" if slip is None else f"{slip:.3f}"
        print(group, n, f"{xy:.3f}", f"{yaw:.3f}", speed, f"{single:.1%}", f"{falls}/{count}")
