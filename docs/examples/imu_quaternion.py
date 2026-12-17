"""离线示例。安装 numpy scipy 后运行 python3 imu_quaternion.py。
右手系，世界 Z 向上。q_AB 把 B 系向量转到 A 系，Hamilton 乘法，内部 wxyz。
假定驱动输出 q_WS，S 为传感器系，B 为机身系。时间用秒，角速度用 rad/s。
"""
import numpy as np
from scipy.spatial.transform import Rotation as R


def rot(q):
    """wxyz → SciPy。拒绝无效输入，归一化有效姿态。"""
    q = np.asarray(q, float)
    if q.shape != (4,) or not np.isfinite(q).all() or np.max(abs(q)) < 1e-12:
        raise ValueError("需要有限、非零的四元数")
    return R.from_quat(q[[1, 2, 3, 0]] / np.max(abs(q)))


def quat(r, prev=None):
    q = r.as_quat()[[3, 0, 1, 2]]
    return -q if prev is not None and np.dot(q, prev) < 0 else q


def body_pose(ros_xyzw, q_BS, prev=None):
    """输入 ROS 的 [x,y,z,w]，消除固定安装旋转，按上一帧选符号。"""
    q_WS = np.roll(np.asarray(ros_xyzw, float), 1)
    return quat(rot(q_WS) * rot(q_BS).inv(), prev)


def integrate(t_s, gyro_S, q0_WB, q_BS, bias_S, max_gap=0.02):
    """逐段保持左端角速度。20 ms 是本例的断帧门限，可按采集频率调整。"""
    t, gyro, bias = (np.asarray(x, float) for x in (t_s, gyro_S, bias_S))
    if t.ndim != 1 or t.size < 2 or gyro.shape != (t.size, 3) or bias.shape != (3,):
        raise ValueError("需要 N 个时间戳、N×3 角速度和三轴零偏")
    dt = np.diff(t)
    if (not all(np.isfinite(x).all() for x in (t, gyro, bias, dt))
            or not np.isfinite(max_gap) or max_gap <= 0
            or np.any(dt <= 0) or np.any(dt > max_gap + 1e-12)):
        raise ValueError("检查数值、时间戳顺序和丢帧")
    omega_B = rot(q_BS).apply(gyro - bias)
    pose = rot(q0_WB)
    out = [quat(pose)]
    for w, h in zip(omega_B[:-1], dt):
        pose = pose * R.from_rotvec(w * h)  # 机身系增量右乘
        out.append(quat(pose, out[-1]))
    return np.array(out)


def gravity_body(q):
    """策略常用的单位下向量，静止时与加速度计测得的比力方向相反。"""
    return rot(q).inv().apply([0., 0., -1.])


def error_body(q, target):
    """从当前姿态到目标的最短旋转向量，用当前机身坐标表示。"""
    return (rot(q).inv() * rot(target)).as_rotvec()


def slerp(a, b, u):
    if not 0 <= u <= 1:
        raise ValueError("插值比例应在 [0,1] 内")
    return quat(rot(a) * R.from_rotvec(u * error_body(a, b)), a)


def demo():
    def check(a, b):
        np.testing.assert_allclose(a, b, atol=1e-10, rtol=0)

    identity = np.array([1., 0., 0., 0.])
    c = np.sqrt(0.5)
    q_BS = np.array([c, 0., 0., c])  # 传感器 X 指向机身 +Y
    check(body_pose([0, 0, 0, 1], identity), identity)
    check(body_pose([0, 0, c, c], q_BS), identity)
    check(gravity_body(identity), [0, 0, -1])

    # 初始机身偏航 90°，加上安装角，传感器在世界系偏航 180°。
    q0 = body_pose([0, 0, 1, 0], q_BS)
    check(q0, [c, 0, 0, c])
    check(body_pose([0, 0, -1, 0], q_BS, q0), q0)
    t = np.arange(201) / 200
    bias = np.array([0.01, -0.02, 0.005])
    gyro = np.tile([0., -np.pi/2, 0.], (len(t), 1)) + bias
    path = integrate(t, gyro, q0, q_BS, bias)
    end = path[-1]
    check(end, [0.5, 0.5, 0.5, 0.5])
    check(gravity_body(end), [0, -1, 0])
    check(error_body(q0, end), [np.pi/2, 0, 0])
    check(error_body(end, -end), [0, 0, 0])
    check(slerp(q0, -end, 0.5), path[100])
    for bad in ([0, 0], [0, -0.005], [0, 0.05], [0, np.nan]):
        try:
            integrate(bad, gyro[:2], q0, q_BS, bias)
        except ValueError:
            continue
        raise AssertionError("异常时间戳未被拦截")
    print("自测通过。1 s 后 q_WB =", end.round(5))
    print("机身系单位重力 =", gravity_body(end).round(5) + 0.)


if __name__ == "__main__":
    demo()
