"""Generate the public B93 engineering data from an optional simulation export.
python scripts/pack-engineering.py [PATH_TO_B93_EXPORT]
No argument rebuilds both standalone model bundles from the public files.
"""
import csv
import json
import math
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

out = Path(__file__).resolve().parents[1] / 'docs' / 'model'
source = Path(sys.argv[1]) if len(sys.argv) > 1 else out
def records(name):
    with (source / name).open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))

def data(name):
    return json.loads((source / name).read_text(encoding='utf-8-sig'))

xml = (source / 'xuandun_b93.xml').read_text(encoding='utf-8-sig')
mjcf = ET.fromstring(xml)
assert mjcf.get('model') == 'xuandun_b93'
urdf = ET.parse(out / 'xuandun_b93.urdf')
joints = {j.get('name'): j for j in urdf.findall('joint')}
motors = {m.get('joint'): m for m in mjcf.findall('./actuator/motor')}
hinges = {j.get('name'): j for j in mjcf.findall('.//joint')}
assert len(joints) == 31 and set(joints) == motors.keys() == hinges.keys()
def nums(v):
    return tuple(map(float, v.split()))
for k,j in joints.items():
    assert math.dist(nums(j.find('axis').get('xyz')), nums(hinges[k].get('axis'))) < 1e-8
    limit = j.find('limit')
    assert math.dist(nums(hinges[k].get('range')), [float(limit.get(s)) for s in ('lower','upper')]) < 1e-8
    assert abs(float(limit.get('effort')) - nums(motors[k].get('ctrlrange'))[1]) < 1e-7
names = sorted({m.get('file') for m in mjcf.findall('./asset/mesh')})
assert len(names) == 89 and all(n.startswith('meshes/') and Path(n).parent == Path('meshes') and (out/n).is_file() for n in names)
if source != out:
    rows = records('joint_parameters.csv')
    modules = records('motors/motor_map.csv')
    assert len(rows) == len(modules) == 31
    by_id = {m['motor_id']:m for m in modules}
    assert len(by_id) == 31
    info = {}
    for row in rows:
        name = row['name']
        limit = joints[name].find('limit')
        for field in ('lower','upper','velocity','effort'):
            assert abs(float(row[field])-float(limit.get(field))) < 1e-7
        ids = row['motors'].split('+')
        assert all(by_id[m]['model'] == row['model'] for m in ids)
        info[name] = dict(motors=ids,model=row['model'],transmission=row['transmission'],
            armature=float(row['armature_sim_kg_m2']),locked=float(row['I_locked_tree_kg_m2']))
    used = {m for i in info.values() for m in i['motors']}
    assert used == by_id.keys()
    fields = ('joint_names','motors','output_axes','motor_axes','pivot_mm','motor_mm',
              'crank_ball_mm','platform_ball_mm','rod_mm','branch','q_min','q_max','shaft_min','shaft_max','J0')
    geom = {k:{n:row[n] for n in fields} for k,row in data('parallel/parallel.json').items()}
    for k,g in geom.items():
        for n in g['joint_names']:
            assert info[n]['transmission'] == k and info[n]['motors'] == g['motors']
    variants = {}
    for m in modules:
        code = m['model']
        assert m['source_url'].startswith('https://www.motorevo.cn/product/')
        if code not in variants:
            variants[code] = dict(modules=[],source=m['source_url'],ratio=float(m['ratio']),
                s2=float(m['rated_torque_nm']),peak=float(m['peak_torque_nm']),rpm=float(m['rated_speed_rpm']))
        variants[code]['modules'].append(m['motor_id'])
    record = data('validation/mujoco_float.json')
    sim = {k:record[k] for k in ('version','steps','dt','max_abs_q','max_tau_ratio','mass_kg','finite')}
    audit = {k:{'shoulder':v['shoulder'],'shank':v['shank']} for k,v in data('validation/comparison.json').items()}
    parts = {r['id']:float(r['delta_g']) for r in records('validation/changes.csv')}
    detail = dict(revision='B93',axes=info,drives=variants,parallel=geom,simulation=sim,contacts=audit,changeG=parts)
    (out/'b93-engineering.json').write_text(json.dumps(detail,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
    (out/'xuandun_b93.xml').write_text(xml,encoding='utf-8',newline='\n')
visuals = [m.get('filename') for m in urdf.findall('./link/visual/geometry/mesh')]
assert sorted(visuals) == names
for archive, prefix, model, meshes in [
    ('xuandun_b93.zip', 'xuandun_b93/', 'xuandun_b93.urdf', visuals),
    ('xuandun_b93_mjcf.zip', '', 'xuandun_b93.xml', names),
]:
    with zipfile.ZipFile(out/archive,'w') as z:
        for name in [model, *meshes]:
            payload = (out/name).read_bytes()
            if name == model:
                payload = payload.replace(b'\r\n', b'\n')
            z.writestr(zipfile.ZipInfo(prefix+name), payload, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
print('B93: 31 joints, 89 referenced visual meshes. URDF and MJCF archives built.')
