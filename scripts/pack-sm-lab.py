"""Pair reference and published L01 left-knee samples for the offline lessons."""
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
index = (directory / 'verified-index.js').read_text(encoding='utf-8')
release = json.loads(index.split('export const release=', 1)[1].split(';', 1)[0])
clips = json.loads(index.split('export const clips=', 1)[1].strip().rstrip(';'))
if release['step'] != 492900 or release['fps'] != 50:
    raise ValueError('Expected the published 50 Hz step 492900 release')
item = next(c for c in clips if c['id'] == 'L01')
source = args.repo / 'data/b93_all_v5/L01.npz'
if hashlib.sha256(source.read_bytes()).hexdigest() != item['npz']:
    raise ValueError('L01 reference differs from the published source')
packed = (directory / str(release['step']) / 'L01.bin').read_bytes()
if hashlib.sha256(packed).hexdigest() != item['checksum']:
    raise ValueError('L01 playback hash mismatch')
poses = np.frombuffer(gzip.decompress(packed), dtype='u1').reshape(38*4, item['count']).T.copy().view('<f4')
with np.load(source, allow_pickle=False) as ref:
    if ref['joint_names'].tolist() != release['joints']:
        raise ValueError('L01 joint order mismatch')
    knee = release['joints'].index('left_knee_pitch')
    curves = np.column_stack([ref['joint_pos'][:, knee], poses[:, 7 + knee]])
if not np.isfinite(curves).all():
    raise ValueError('Invalid knee samples')
study = dict(knee=np.rint(curves.astype(float)*1e6).astype(int).tolist())
out = '// L01 left knee, microradians. Reference and Play.\nexport const study=' + json.dumps(study, separators=(',', ':')) + ';\n'
path = site / 'sm-lab-data.js'
if args.check:
    if out != path.read_text(encoding='utf-8'):
        raise SystemExit(f'Regenerate {path}')
else:
    path.write_text(out, encoding='utf-8')
