"""Puts the trained numbers back into the ONNX file, adds the three new outputs and shrinks it to a quarter.

  python pack.py <folder with MiniLM onnx> <folder with weights.npz> <app/assets/brain>"""
import sys, json, pathlib, shutil, tempfile
import numpy as np, onnx
from onnx import numpy_helper as nh, helper as oh, TensorProto as TP
from onnxruntime.quantization import quantize_dynamic, QuantType
from lessons import INTENTS, SLOTS
BASE, WORK, OUT = map(pathlib.Path, sys.argv[1:4]); w = np.load(WORK / 'weights.npz'); m = onnx.load(BASE / 'model.onnx'); g = m.graph; init = {i.name: i for i in g.initializer}
def put(name, v): old = nh.to_array(init[name]); assert old.shape == v.shape, (name, old.shape, v.shape); init[name].CopyFrom(nh.from_array(v.astype(old.dtype), name))
mat = sorted((k for k in init if k.startswith('onnx::MatMul_') and len(init[k].dims) == 2), key=lambda k: int(k.split('_')[1]))
put('embeddings.word_embeddings.weight', w['word']); pos = nh.to_array(init['embeddings.position_embeddings.weight']).copy(); pos[:32] = w['pos']; put('embeddings.position_embeddings.weight', pos); typ = nh.to_array(init['embeddings.token_type_embeddings.weight']).copy(); typ[0] = w['typ']; put('embeddings.token_type_embeddings.weight', typ)
put('embeddings.LayerNorm.weight', w['ln/0']); put('embeddings.LayerNorm.bias', w['ln/1'])
for i in range(6):
    for k, (part, name) in enumerate([('q', 'attention.self.query'), ('k', 'attention.self.key'), ('v', 'attention.self.value'), ('o', 'attention.output.dense'), ('f1', 'intermediate.dense'), ('f2', 'output.dense')]): put(mat[i * 6 + k], w[f'layers/{i}/{part}/0']); put(f'encoder.layer.{i}.{name}.bias', w[f'layers/{i}/{part}/1'])
    for part, name in (('n1', 'attention.output.LayerNorm'), ('n2', 'output.LayerNorm')): put(f'encoder.layer.{i}.{name}.weight', w[f'layers/{i}/{part}/0']); put(f'encoder.layer.{i}.{name}.bias', w[f'layers/{i}/{part}/1'])
for k in ('h', 'intent', 'tag'): g.initializer.extend([nh.from_array(w[k + '/0'].astype(np.float32), k + '_w'), nh.from_array(w[k + '/1'].astype(np.float32), k + '_b')])
N = oh.make_node; x = g.output[0].name
g.node.extend([N('MatMul', [x, 'tag_w'], ['tag_m']), N('Add', ['tag_m', 'tag_b'], ['tags']), N('Cast', ['attention_mask'], ['mask_f'], to=TP.FLOAT), N('Unsqueeze', ['mask_f'], ['mask_u'], axes=[2]), N('Mul', [x, 'mask_u'], ['kept']), N('ReduceSum', ['kept'], ['total'], axes=[1], keepdims=0), N('ReduceSum', ['mask_f'], ['count'], axes=[1], keepdims=1), N('Div', ['total', 'count'], ['vec']),
                N('MatMul', ['vec', 'h_w'], ['h_m']), N('Add', ['h_m', 'h_b'], ['h_a']), N('Tanh', ['h_a'], ['h_t']), N('MatMul', ['h_t', 'intent_w'], ['i_m']), N('Add', ['i_m', 'intent_b'], ['intent'])])
del g.output[:]; tags = ['O'] + [p + s for s in SLOTS for p in ('B-', 'I-')]
g.output.extend([oh.make_tensor_value_info('intent', TP.FLOAT, ['b', len(INTENTS)]), oh.make_tensor_value_info('tags', TP.FLOAT, ['b', 't', len(tags)]), oh.make_tensor_value_info('vec', TP.FLOAT, ['b', 384])])
onnx.checker.check_model(m); OUT.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as t: f = pathlib.Path(t) / 'full.onnx'; onnx.save(m, f); quantize_dynamic(f, OUT / 'brain.onnx', weight_type=QuantType.QInt8, per_channel=True); shutil.copy(f, WORK / 'full.onnx')
shutil.copy(BASE / 'vocab.txt', OUT / 'vocab.txt'); (OUT / 'brain.json').write_text(json.dumps(dict(intents=INTENTS, tags=tags)) + '\n'); print(*(f'{p.name} {p.stat().st_size / 1e6:.1f} MB' for p in OUT.iterdir()), sep='\n')
