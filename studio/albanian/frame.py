# skel.py : finds where each number of the model sits in the finished files, and writes the files without them (they are filled in on the owner's computer)
import onnx, numpy as np, json, gzip, sys, os, hashlib
from onnx import numpy_helper as nh
import ggml
src, d, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); _, _, T = ggml.read(src); T = {k: np.ascontiguousarray(a, 'f4') for k, (_, a) in T.items()}
H = {}
for k, a in T.items():
    H[hashlib.md5(a.tobytes()).hexdigest()] = [k, 0]
    if a.ndim == 2 and min(a.shape) > 1: H.setdefault(hashlib.md5(np.ascontiguousarray(a.T).tobytes()).hexdigest(), [k, 1])
H[hashlib.md5(T['decoder.positional_embedding'][:224].tobytes()).hexdigest()] = ['decoder.positional_embedding', 0]
find = lambda a: H.get(hashlib.md5(np.ascontiguousarray(a, 'f4').tobytes()).hexdigest()); M = {}
for part in ('encoder', 'decoder'):
    F = {i.name: nh.to_array(i) for i in onnx.load(f'{d}/small-{part}.onnx').graph.initializer}; raw = bytearray(open(f'{d}/small-{part}.int8.onnx', 'rb').read()); m = onnx.load_from_string(bytes(raw)); I = {i.name: i for i in m.graph.initializer}; L = []; left = 0; seen = set()
    def put(i, how):
        b = i.raw_data; assert b, i.name; p = raw.find(b)
        while p in seen: p = raw.find(b, p + 1)
        assert p >= 0, i.name; seen.add(p); L.append([p, len(b), *how]); raw[p:p + len(b)] = bytes(len(b))
    for n, i in I.items():
        if n.endswith('_quantized'):
            b = n[:-10]; w = find(F[b]); assert w, (n, F[b].shape); put(i, [w[0], w[1], 1]); continue
        a = nh.to_array(i)
        if a.dtype != np.float32 or a.size < 32: left += a.nbytes; continue
        w = find(a)
        if not w: print('stays', part, n, a.shape); left += a.nbytes; continue
        put(i, [w[0], w[1], 0])
    L.sort(); M[part] = L; open(f'{out}/{part}.onnx.gz', 'wb').write(gzip.compress(bytes(raw), 9, mtime=0)); print(part, len(L), 'filled in,', left, 'bytes stay,', os.path.getsize(f'{out}/{part}.onnx.gz'), 'packed')
open(f'{out}/tokens.txt.gz', 'wb').write(gzip.compress(open(f'{d}/small-tokens.txt', 'rb').read(), 9, mtime=0)); json.dump(M, open(f'{out}/map.json', 'w'), separators=(',', ':')); os.system(f'ls -la {out} | cut -c24-')
