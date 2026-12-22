"""Generate only the plotted knee samples and error summaries for the offline lessons."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument('repo', type=Path)
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
site = Path(__file__).resolve().parents[1] / 'docs'
directory = site / 'motions'
index = (directory / 'policy-index.js').read_text(encoding='utf-8')
release = json.loads(index.split('release=')[1].split(';')[0])
clips = json.loads(index.split('clips=')[1].strip().rstrip(';'))
item = next(c for c in clips if c['id'] == 'L01')
source = args.repo / 'data/b93_all_v5/L01.npz'
assert hashlib.sha256(source.read_bytes()).hexdigest() == item['npz']
packed = (directory / str(release['step']) / 'L01.bin').read_bytes()
assert hashlib.sha256(packed).hexdigest() == item['checksum']
poses = np.frombuffer(gzip.decompress(packed), dtype='u1').reshape(38*4,-1).T.copy().view('<f4')
with np.load(source, allow_pickle=False) as ref:
    assert ref['joint_names'][3] == release['joints'][3] == 'left_knee_pitch'
    curves = np.column_stack([ref['joint_pos'][:,3],poses[:,10]])
assert len(curves) == item['count'] and release['fps'] == 50
study = dict(knee=np.rint(curves.astype(float)*1e6).astype(int).tolist(),
             scores=[[c['id'],c['title'],c['jointRMSE'],c['rootRMSE'],c['stop'],c['reason']] for c in clips])
out = '// Derived display values. Knee in microradians, scores in degrees and metres.\nexport const study=' + json.dumps(study, ensure_ascii=False, separators=(',', ':')) + ';\n'
path = site / 'sm-lab-data.js'
if args.check:
    assert out == path.read_text(encoding='utf-8')
else:
    path.write_text(out, encoding='utf-8')
