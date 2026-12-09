import mujoco

xml = """
<mujoco>
  <option timestep="0.005" gravity="0 0 0"/>
  <worldbody>
    <body name="thigh">
      <joint name="hip" type="hinge" axis="0 1 0"/>
      <geom type="capsule" fromto="0 0 0 0 0 -0.3" size="0.03" mass="0.8"/>
    </body>
  </worldbody>
  <actuator><motor name="hip_motor" joint="hip" gear="1"/></actuator>
</mujoco>
"""
model = mujoco.MjModel.from_xml_string(xml)
data = mujoco.MjData(model)
data.ctrl[model.actuator("hip_motor").id] = 1.0
for _ in range(4):
    mujoco.mj_step(model, data)
q = data.joint("hip").qpos[0]
dq = data.joint("hip").qvel[0]
print(f"t={data.time:.3f} s, q={q:.6f} rad, dq={dq:.6f} rad/s")
