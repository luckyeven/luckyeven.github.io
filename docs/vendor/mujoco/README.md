# MuJoCo 4.2.0 for the browser

Google DeepMind [official WebAssembly bindings](https://github.com/google-deepmind/mujoco/tree/4.2.0/wasm), Apache 2.0. See [LICENSE](LICENSE). Original [npm tarball](https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-4.2.0.tgz), SHA-1 ac5c23f5b5657089d3b3e53534bd1b3151c081de.

The single-thread ESM loader is the package's mujoco.js with trailing whitespace removed. No SharedArrayBuffer, cross-origin isolation or runtime CDN is required. The six core-4.2.0-N.bin files contain the unmodified single-threaded mujoco.wasm, gzip compressed and split for concurrent download. The module worker checks its uncompressed length and SHA-256. Reproduce from the npm package in this directory with Node:

```js
const fs = require('node:fs');
const z = require('node:zlib');
const bytes = fs.readFileSync('package/mujoco.wasm');
const data = z.gzipSync(bytes, {level: 9});
for (let i = 0; i < 6; i++) {
  fs.writeFileSync('core-4.2.0-'+i+'.bin',data.subarray(Math.floor(data.length*i/6),Math.floor(data.length*(i+1)/6)));
}
```

## Compact browser transport

The six `lite-4.2.0-N.bin` files concatenate to one XZ stream using LZMA2, a 1 MiB dictionary and CRC32. Each part is 217,052 bytes. The decoded 6,143,410-byte engine is identical to the original distribution, including its name section. Its SHA-256 is `669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a`. The original gzip files remain available for fallback.

Run `python scripts/pack-xz.py` and `node --test tests/physics-xz.mjs` from the repository root to rebuild the compact files and verify both formats. The XZ stream and decoder total 1,322,764 bytes before HTTP compression, saving 434,859 bytes over the gzip stream. This comparison covers engine delivery only.

The stream decoder is [xz-decompress 0.2.3](https://registry.npmjs.org/xz-decompress/-/xz-decompress-0.2.3.tgz) (MIT, [notices](XZ-LICENSE.txt)). Archive SHA-1 `30347af971a6130eb98152a88bf9e79116853022`. To reproduce the ESM adapter, read `package/dist/package/xz-decompress.min.js` from that archive and apply these substitutions, preserving the original copyright header and embedded decoder.

```js
const esm = source.replace('!function(A,I)', 'const xzNS={};\n!function(A,I)')
  .replace('}(this,', '}(xzNS,') + '\nexport const {XzReadableStream}=xzNS["xz-decompress"];\n';
```
