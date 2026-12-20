"""Reproduce the compact browser build from the original six MuJoCo gzip chunks."""
import gzip
import hashlib
import lzma
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'docs' / 'vendor' / 'mujoco'
wasm_hash = '669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a'
xz_hash = 'bdd8f2fd83eb1e8daed4cc9cdf45bdbb4a44ad42bb45c3f514250dca3b1d4c51'


def main():
    data = b''.join((root / f'core-4.2.0-{i}.bin').read_bytes() for i in range(6))
    source = gzip.decompress(data)
    if hashlib.sha256(source).hexdigest() != wasm_hash:
        raise ValueError('Input does not match the verified MuJoCo 4.2.0 binary')
    compressed = lzma.compress(
        source, format=lzma.FORMAT_XZ, check=lzma.CHECK_CRC32,
        filters=[{'id': lzma.FILTER_LZMA2, 'preset': 6, 'dict_size': 1 << 20}],
    )
    # liblzma versions can differ. Never silently break the loader or cache.
    if len(compressed) != 6 * 217052 or hashlib.sha256(compressed).hexdigest() != xz_hash:
        raise ValueError('Different XZ output. Review the encoder version before updating lengths or hashes.')
    if lzma.decompress(compressed) != source:
        raise ValueError('XZ round trip failed')
    for i in range(6):
        (root / f'lite-4.2.0-{i}.bin').write_bytes(compressed[i*217052:(i+1)*217052])
    print('MuJoCo 4.2.0 gzip %d bytes, XZ %d bytes, decoder %d bytes' %
          (len(data), len(compressed), (root / 'xz-decompress.js').stat().st_size))


if __name__ == '__main__':
    main()
