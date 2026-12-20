"""离线阶梯正弦分析；不连接或控制设备。CSV: t_s,f_hz,command,measured。
默认只报主值相位；--corner-hz 明确指定一阶参考模型，才做有界延迟辨识。
"""
import argparse
import csv
import json
import math
import re
from pathlib import Path

import numpy as np

FIELDS = ["t_s", "f_hz", "command", "measured"]
FREQUENCIES = (1, 2, 5, 8, 10, 12, 16, 20, 25, 32, 40, 50)
DEFAULTS = dict(minAmplitude=1e-10, residualLimit=.1, phaseToleranceDeg=8,
                minDelayMs=0, maxDelayMs=80, cornerHz=None, commandRateHz=None,
                measurementRateHz=None, maxGroupDelayMs=None, dcGainDb=None, settleMs=0)


def wrap_phase(x):
    return (x + 180) % 360 - 180


def response(f, corner, delay_ms=0):
    return -10 * math.log10(1 + (f/corner)**2), -math.degrees(math.atan(f/corner)) - .36*f*delay_ms


def example(delay_ms=5, fs=1000, frequencies=FREQUENCIES, harmonic=.001):
    frequencies = tuple(frequencies)
    if (not math.isfinite(delay_ms) or delay_ms < 0 or not math.isfinite(fs)
            or fs <= 0 or any(not math.isfinite(f) or f <= 0 for f in frequencies)
            or sum(math.floor(6*fs/f+.5) for f in frequencies) > 120000):
        raise ValueError("合成参数无效或数据过多")
    start = 0
    for f in frequencies:
        n = math.floor(6*fs/f + .5)
        t = np.arange(n) / fs
        angle = 2*np.pi*f*t
        H = np.exp(-2j*np.pi*f*delay_ms/1000) / (1 + 1j*f/10)
        x = .3 + .1*np.sin(angle)
        y = .28 + .1*abs(H)*np.sin(angle+np.angle(H)) + harmonic*np.sin(3*angle)
        for row in zip((start+np.arange(n))/fs, np.full(n, f), x, y):
            yield [float(f"{v:.10f}") for v in row]
        start += n


DECIMAL = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")


def _lines(file):
    """和网页一样，跳过空白行，保留引号内的换行，拒绝未引用字段里的双引号。"""
    quoted = False
    for n, line in enumerate(file, 1):
        if not quoted and not line.strip():
            continue
        # csv.reader(strict=True) 仍把无引号字段中的双引号当普通字符。
        # 连续两个引号会切换两次状态，其实际转义由 csv.reader 处理。
        if '"' in line:
            for m in re.finditer('"', line):
                i = m.start()
                if not quoted and i and line[i-1] not in ',"':
                    raise ValueError(f"CSV 第 {n} 行的引号位置错误")
                quoted = not quoted
        yield line


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.reader(_lines(file), strict=True)
        try:
            cols = [s.strip() for s in next(reader, [])]
            if not set(FIELDS) <= set(cols) or "" in cols or len(set(cols)) != len(cols):
                raise ValueError("表头列名须非空、唯一，且包含 " + ", ".join(FIELDS))
            ids = [cols.index(k) for k in FIELDS]
            for i, row in enumerate(reader, 2):
                if i > 120001:
                    raise ValueError("请截取不超过 12 万行的完整频段")
                if len(row) != len(cols):
                    raise ValueError(f"CSV 第 {i} 条记录的列数与表头不一致")
                values = [row[j].strip() for j in ids]
                if not all(DECIMAL.fullmatch(s) for s in values):
                    raise ValueError(f"CSV 第 {i} 条记录有空值或非十进制数")
                values = [float(s) for s in values]
                if not all(math.isfinite(x) for x in values):
                    raise ValueError(f"CSV 第 {i} 条记录存在非有限数值")
                yield values
        except csv.Error as exc:
            raise ValueError(f"CSV 格式错误，请核对引号和字段长度 ({exc})") from exc


def fit(t, z, f, min_amplitude=1e-10):
    w = 2*np.pi*f*(t-t[0])
    A = np.column_stack((np.sin(w), np.cos(w), np.ones_like(t)))
    centered = A[:, :2] - A[:, :2].mean(axis=0)
    g = centered.T @ centered
    (a, b, c), _, rank, _ = np.linalg.lstsq(A, z, rcond=None)
    if rank < 3 or np.linalg.det(g) <= 1e-12*len(t)**2 or np.hypot(a,b) < min_amplitude:
        raise ValueError(f"{f:g} Hz 无法可靠估计幅相")
    return complex(a,b), float(np.linalg.norm(z-A@[a,b,c])/np.linalg.norm(z-z.mean()))


def options(user):
    o = {**DEFAULTS, **user}
    for k in ("minAmplitude", "residualLimit", "phaseToleranceDeg"):
        if not math.isfinite(o[k]) or o[k] <= 0:
            raise ValueError("无效参数 " + k)
    if o["phaseToleranceDeg"] >= 90 or o["residualLimit"] >= 1:
        raise ValueError("残差/相位容差不合理")
    for k in ("cornerHz", "commandRateHz", "measurementRateHz", "maxGroupDelayMs"):
        if o[k] is not None and (not math.isfinite(o[k]) or o[k] <= 0):
            raise ValueError("无效参数 " + k)
    lo, hi = o["minDelayMs"], o["maxDelayMs"]
    if not (math.isfinite(lo) and math.isfinite(hi) and 0 <= lo <= hi <= 10000):
        raise ValueError("延迟搜索范围无效")
    if not math.isfinite(o["settleMs"]) or o["settleMs"]<0:
        raise ValueError("无效稳态等待时间")
    if o["dcGainDb"] is not None and not math.isfinite(o["dcGainDb"]):
        raise ValueError("无效直流增益")
    if o["cornerHz"] is not None and o["maxGroupDelayMs"] is not None:
        raise ValueError("请选择模型辨识或有界展开之一")
    return o


def point(group, o):
    t, freq, x, y = group.T
    f = float(freq[0])
    gaps = np.diff(t)
    if not len(gaps):
        raise ValueError(f"{f:g} Hz 段缺少样本")
    dt = float(np.median(gaps))
    max_gap = float(gaps.max())
    fs = 1/dt
    # One ULP of a Unix timestamp can matter at exactly 10 points per period.
    # Cap the allowance at both 1 µs and 0.1% of a sample interval.
    clock_scale = max(1, abs(t[0]), abs(t[-1]))
    time_tol = min(1e-6, .001*dt, max(1e-8/f, np.finfo(float).eps*clock_scale))
    for name, rate, tol in (("记录", fs, time_tol), ("指令源", o["commandRateHz"], 0),
                            ("反馈源", o["measurementRateHz"], 0)):
        if rate is None:
            continue
        if f >= rate/2-1e-9:
            raise ValueError(f"{f:g} Hz：{name}达到/超过 Nyquist {rate/2:g} Hz")
        if f/rate > .1+f*tol:
            raise ValueError(f"{f:g} Hz：{name}不足每周期 10 个独立样本")
    if max_gap*f > .1+f*time_tol:
        raise ValueError(f"{f:g} Hz 段最大采样间隔超过周期的 1/10（丢帧或采样率不足）")
    keep = t-t[0] >= max(2/f,o["settleMs"]/1000)-time_tol
    t,x,y = t[keep],x[keep],y[keep]
    if len(t) < 30 or t[-1]-t[0]+dt < 3/f-2*time_tol:
        raise ValueError(f"{f:g} Hz 段偏短：舍弃指定稳态等待（至少两周期）后再留三周期")

    def transfer(tt, xx, yy):
        X, rx = fit(tt, xx, f, o["minAmplitude"])
        Y, ry = fit(tt, yy, f, o["minAmplitude"])
        H = Y/X
        return dict(mag=20*math.log10(abs(H)), wrappedPhase=wrap_phase(math.degrees(np.angle(H))),
                    residual=max(rx,ry), inputAmplitude=float(abs(X)), outputAmplitude=float(abs(Y)))

    p = transfer(t,x,y)
    m = len(t)//2
    a,b = transfer(t[:m],x[:m],y[:m]),transfer(t[m:],x[m:],y[m:])
    split_mag = abs(a["mag"]-b["mag"])
    split_phase = abs(wrap_phase(a["wrappedPhase"]-b["wrappedPhase"]))
    jitter = float(np.median(abs(gaps-dt))/dt)
    flags = []
    if p["residual"] > o["residualLimit"]:
        flags.append("high_residual")
    if split_mag > 1 or split_phase > 10:
        flags.append("nonstationary")
    if max_gap > 1.5*dt or jitter > .2:
        flags.append("irregular_sampling")
    if not all(math.isfinite(v) for v in p.values()):
        raise ValueError(f"{f:g} Hz 幅相无法确定")
    return dict(f=f, **p, phase=None, phaseStatus="wrapped_only", fs=fs, samplesPerCycle=fs/f,
                maxGapMs=1000*max_gap, jitter=jitter, splitMagDb=split_mag, splitPhaseDeg=split_phase,
                quality="suspect" if flags else "ok", flags=flags)


def identify(rows,o):
    def fail(status, **kw):
        return dict(status=status, ms=None, **kw)
    valid = [r for r in rows if r["quality"]=="ok"]
    if len(valid)<3 or valid[-1]["f"]-valid[0]["f"]<5:
        return fail("insufficient_band")
    f = np.array([r["f"] for r in valid])
    model = np.array([response(v,o["cornerHz"]) for v in f])
    offsets = np.array([r["mag"] for r in valid])-model[:,0]
    gain_db = float(offsets.mean())
    mag_error_db = float(abs(offsets-gain_db).max())
    if mag_error_db>1:
        return fail("model_mismatch", magErrorDb=mag_error_db)
    residuals = wrap_phase(np.array([r["wrappedPhase"] for r in valid])-model[:,1])
    # Intersect all continuous delay windows, including aliases; no search grid.
    intervals = [[o["minDelayMs"],o["maxDelayMs"]]]
    tol = o["phaseToleranceDeg"]
    slopes=.36*f
    for a,q in zip(slopes,residuals):
        a,q=float(a),float(q)
        k0=math.ceil((q+a*o["minDelayMs"]-tol)/360)
        k1=math.floor((q+a*o["maxDelayMs"]+tol)/360)
        if k1-k0>100000:
            return fail("search_too_large")
        windows=[[(360*k-tol-q)/a,(360*k+tol-q)/a] for k in range(k0,k1+1)]
        nxt,j=[],0
        for lo,hi in intervals:
            while j<len(windows) and windows[j][1]<lo:
                j+=1
            h=j
            while h<len(windows) and windows[h][0]<=hi:
                l,u=max(lo,windows[h][0]),min(hi,windows[h][1])
                if l<=u:
                    nxt.append([l,u])
                h+=1
        intervals=nxt
        if not intervals:
            return fail("model_mismatch",magErrorDb=mag_error_db)
    if len(intervals)!=1:
        return fail("ambiguous_delay",intervals=intervals,magErrorDb=mag_error_db)
    lo,hi=intervals[0]
    if hi-lo>5:
        return fail("weak_delay_constraint",intervals=intervals,magErrorDb=mag_error_db)
    mid=(lo+hi)/2
    e=wrap_phase(residuals+slopes*mid)
    ms=max(lo,min(hi,mid-float(e@slopes/(slopes@slopes))))
    errors=abs(wrap_phase(residuals+slopes*ms))
    return dict(status="identified",ms=ms,rms=float(np.sqrt((errors**2).mean())),max=float(errors.max()),
                intervals=intervals,magErrorDb=mag_error_db,gainDb=gain_db,usedFrequencies=f.tolist())


def bounded(rows,o):
    # Carry the feasible interval from the DC anchor across all observations.
    lo,hi,f0,active=0,0,0,True
    tol=o["phaseToleranceDeg"]
    for r in rows:
        if not active or r["quality"]!="ok":
            active=False
            r["phaseStatus"]="unresolved"
            continue
        step=.36*o["maxGroupDelayMs"]*(r["f"]-f0)
        lo,hi=lo-step,hi+step
        k0=math.ceil((lo-tol-r["wrappedPhase"])/360)
        k1=math.floor((hi+tol-r["wrappedPhase"])/360)
        if k0!=k1:
            active=False
            r["phaseStatus"]="inconsistent_bound" if k0>k1 else "ambiguous_branch"
            continue
        r["phase"]=r["wrappedPhase"]+360*k0
        r["phaseStatus"]="bounded"
        lo=max(lo,r["phase"]-tol)
        hi=min(hi,r["phase"]+tol)
        f0=r["f"]


def tracking_bandwidth(rows,baseline):
    if baseline is None:
        return dict(status="unknown_baseline")
    threshold=baseline-20*math.log10(math.sqrt(2))
    if not rows or rows[0]["quality"]!="ok" or rows[0]["mag"]<threshold:
        return dict(status="unbracketed",threshold=threshold)
    for a,b in zip(rows,rows[1:]):
        if b["quality"]!="ok":
            return dict(status="quality_gap",threshold=threshold)
        if a["mag"]>=threshold>=b["mag"] and a["mag"]>b["mag"]:
            r=(threshold-a["mag"])/(b["mag"]-a["mag"])
            return dict(status="bracketed",threshold=threshold,hz=a["f"]*(b["f"]/a["f"])**r,bracket=[a["f"],b["f"]])
    return dict(status="not_crossed",threshold=threshold,maxHz=rows[-1]["f"])


def analyze(rows, **kwargs):
    o=options(kwargs)
    data=[]
    for r in rows:
        if len(data)>=120000:
            raise ValueError("请截取不超过 12 万行的完整频段")
        data.append(r)
    data=np.array(data,float)
    if (data.ndim!=2 or data.shape[1]!=4 or len(data)<2 or not np.isfinite(data).all()
            or np.any(np.diff(data[:,0])<=0) or np.any(data[:,1]<=0)):
        raise ValueError("需要四列数值、正频率、严格递增时间和有限数值")
    parts=np.split(data,1+np.flatnonzero(np.diff(data[:,1])))
    if len(parts)>300 or any(a[0,1]>=b[0,1] for a,b in zip(parts,parts[1:])):
        raise ValueError("频率需逐段递增，每个频点一整段，最多 300 段")
    rows=[point(g,o) for g in parts]
    prev=0
    for r in rows:
        r["nearestPhase"]=prev+wrap_phase(r["wrappedPhase"]-prev)
        prev=r["nearestPhase"]
    delay=dict(status="not_requested",ms=None) if o["cornerHz"] is None else identify(rows,o)
    if delay["status"]=="identified":
        for r in rows:
            if r["quality"]!="ok":
                r["phaseStatus"]="unresolved"
                continue
            ref=response(r["f"],o["cornerHz"],delay["ms"])[1]
            r["phase"]=ref+wrap_phase(r["wrappedPhase"]-ref)
            r["phaseStatus"]="model_conditioned"
    elif o["maxGroupDelayMs"] is not None:
        bounded(rows,o)
    warnings=[]
    if o["commandRateHz"] is None or o["measurementRateHz"] is None:
        warnings.append("source_rates_unknown")
    if any(r["quality"]!="ok" for r in rows):
        warnings.append("suspect_segments")
    if any(r["phase"] is None for r in rows):
        warnings.append("phase_unresolved")
    return dict(rows=rows,delay=delay,bandwidth=tracking_bandwidth(rows,o["dcGainDb"]),warnings=warnings)


def estimate(rows, **opts):
    """兼容原 Nx4 数组接口；第三列 NaN = 无可辨识的展开分支。"""
    return np.array([[r["f"],r["mag"],r["phase"] if r["phase"] is not None else np.nan,r["residual"]]
                     for r in analyze(rows,**opts)["rows"]])


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("file",type=Path,nargs="?")
    ap.add_argument("--save-demo",type=Path)
    ap.add_argument("--demo-delay-ms",type=float,default=5)
    ap.add_argument("--corner-hz",type=float,help="已独立验证的参考一阶截止频率")
    ap.add_argument("--min-delay-ms",type=float,default=0)
    ap.add_argument("--max-delay-ms",type=float,default=80)
    ap.add_argument("--command-rate-hz",type=float)
    ap.add_argument("--measurement-rate-hz",type=float)
    ap.add_argument("--max-group-delay-ms",type=float,help="必须已知 DC 相位为 0，且此值是总群延迟绝对上界")
    ap.add_argument("--dc-gain-db",type=float,help="已确认的闭环低频平台 dB；仅该通道可报告跟踪带宽")
    ap.add_argument("--min-amplitude",type=float,default=1e-10)
    ap.add_argument("--phase-tolerance-deg",type=float,default=8)
    ap.add_argument("--residual-limit",type=float,default=.1)
    ap.add_argument("--settle-ms",type=float,default=0,help="丢弃 max(两周期, 此毫秒数) 的起始段")
    ap.add_argument("--json",action="store_true")
    args=ap.parse_args()
    if args.save_demo:
        with args.save_demo.open("x",newline="",encoding="utf-8") as file:
            writer=csv.writer(file)
            writer.writerow(FIELDS)
            writer.writerows(example(args.demo_delay_ms))
    # Do not assume the model, input update rate or DC gain for imported data.
    demo=args.file is None
    corner=args.corner_hz if args.corner_hz is not None else (10 if demo and args.max_group_delay_ms is None else None)
    out=analyze(example(args.demo_delay_ms) if demo else read(args.file),cornerHz=corner,
                minDelayMs=args.min_delay_ms,maxDelayMs=args.max_delay_ms,
                commandRateHz=args.command_rate_hz if args.command_rate_hz is not None else (1000 if demo else None),
                measurementRateHz=args.measurement_rate_hz if args.measurement_rate_hz is not None else (1000 if demo else None),
                maxGroupDelayMs=args.max_group_delay_ms,dcGainDb=args.dc_gain_db if args.dc_gain_db is not None else (0 if demo else None),
                minAmplitude=args.min_amplitude,phaseToleranceDeg=args.phase_tolerance_deg,residualLimit=args.residual_limit,settleMs=args.settle_ms)
    if args.json:
        print(json.dumps(out,ensure_ascii=False,allow_nan=False))
    else:
        print("Hz      dB     wrapped_deg   unfolded_deg   max_residual   quality")
        for r in out["rows"]:
            p="--" if r["phase"] is None else f'{r["phase"]:.2f}'
            print(f'{r["f"]:5g} {r["mag"]:8.3f} {r["wrappedPhase"]:12.2f} {p:>14} {100*r["residual"]:10.2f}%   {r["quality"]} {",".join(r["flags"])}')
        print("delay:",out["delay"])
        print("tracking bandwidth (only for confirmed closed-loop tracking):",out["bandwidth"])
        print("warnings:",out["warnings"])
