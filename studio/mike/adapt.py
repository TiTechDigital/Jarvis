# Prepares Mike, a voice made for Piper 1.5, for the speech engine of TiJarvis (sherpa-onnx 1.13.8).
#   python adapt.py <folder with en_US-mike-medium.onnx and .onnx.json> <../../app/voice/mike>       needs: pip install onnx
# The engine hands over "a" and "ɪ" as two sounds. Voices made for Piper 1.5 know them as one, "aɪ". So a few steps come before the
# first step of the network and join them. A model file may be continued at its end, so the voice itself stays as it was published:
# two names in it are changed in place, and join.bin is what goes behind it. app/voice/mike/make.js does that on every computer.
import hashlib, json, os, sys
import numpy as np, onnx
from onnx import helper as h, numpy_helper as nh, TensorProto as T

SRC, OUT = sys.argv[1:3]; NAME = 'en_US-mike-medium.onnx'
raw = open(os.path.join(SRC, NAME), 'rb').read(); about = json.load(open(os.path.join(SRC, NAME + '.json'))); ids = about['phoneme_id_map']
nodes, numbers = [], []
def num(name, value): numbers.append(nh.from_array(np.array(value, dtype=np.int64), name)); return name
def step(op, given, out, **k): nodes.append(h.make_node(op, given, [out], **k)); return out

# What the engine gives is called inpuT from now on, and what the network reads keeps its name, input.
num('J0', 0); num('J1', [1]); num('J2', [2]); num('Jz', [0]); num('Jend', [2 ** 62]); num('Jnone', -1); num('Jroom', [0, 0, 0, 2])
after = step('Pad', [step('Slice', ['inpuT', 'J2', 'Jend', 'J1'], 'Jcut'), 'Jroom', 'Jnone'], 'Jafter')   # the sound two places on: between two sounds there is always a rest
now, found = 'inpuT', None
for k, (a, b) in enumerate(about['vowel_clusters']):
    hit = step('And', [step('Equal', ['inpuT', num(f'Ja{k}', ids[a][0])], f'Jx{k}'), step('Equal', [after, num(f'Jb{k}', ids[b][0])], f'Jy{k}')], f'Jhit{k}')
    now = step('Where', [hit, num(f'Jc{k}', ids[a + b][0]), now], f'Jnow{k}'); found = step('Or', [found, hit], f'Jfound{k}') if found else hit
count = step('Cast', [found], 'Jcount', to=T.INT64)
def later(n): return step('Slice', [step('Pad', [count, num(f'Jp{n}', [0, n, 0, 0]), 'J0'], f'Jl{n}'), 'Jz', num(f'Jt{n}', [-n]), 'J1'], f'Jm{n}')
stays = step('Equal', [step('Add', [later(1), later(2)], 'Jgone'), 'J0'], 'Jstays')   # the rest and the second sound of a pair go
num('Jflat', [-1]); line = step('Compress', [step('Reshape', [now, 'Jflat'], 'Jline'), step('Reshape', [stays, 'Jflat'], 'Jkeep')], 'Jleft', axis=0)
whole = step('Concat', [step('Slice', [line, 'Jz', 'J1', 'Jz'], 'Jfirst'), 'Jz', step('Slice', [line, 'J1', 'Jend', 'Jz'], 'Jother')], 'Jwhole', axis=0)   # and a rest behind the sign for the start, as in Piper
step('Unsqueeze', [whole, 'Jz'], 'input'); step('Shape', [whole], 'input_lengths')

tail = onnx.ModelProto(); tail.graph.node.extend(nodes); tail.graph.initializer.extend(numbers)
for k, v in dict(model_type='vits', comment='piper', language='English', voice=about['espeak']['voice'], has_espeak='1', n_speakers='1', sample_rate=str(about['audio']['sample_rate'])).items():
    e = tail.metadata_props.add(); e.key, e.value = k, v
tail = tail.SerializeToString()
change = []
for old, new in ((b'\n\x05input\x12', b'\n\x05inpuT\x12'), (b'\n\rinput_lengths\x12', b'\n\rinput_lengthS\x12')):
    at = raw.rindex(old); change.append([at, new.hex()]); raw = raw[:at] + new + raw[at + len(new):]
done = raw + tail; m = onnx.load_from_string(done); assert [i.name for i in m.graph.input] == ['inpuT', 'input_lengthS', 'scales'] and len(m.metadata_props) == 7
open(os.path.join(OUT, 'join.bin'), 'wb').write(tail)
json.dump({'size': len(raw), 'change': change, 'whole': hashlib.sha256(done).hexdigest()}, open(os.path.join(OUT, 'map.json'), 'w'))
open(os.path.join(OUT, 'tokens.txt'), 'w').write(''.join(f'{k} {v[0]}\n' for k, v in ids.items() if len(k) == 1))
print(len(tail), 'bytes behind the voice', json.dumps(change))
