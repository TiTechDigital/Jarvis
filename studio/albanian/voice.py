# voice.py : the Albanian voice comes in two pieces. This joins them into one model his own speech engine reads (as a "vits" with letters).
# python -I voice.py <folder with the pieces> <out folder> [voices.bin of Kokoro]
import sys, json, os, numpy as np, onnx
from onnx import helper as h, numpy_helper as nh, compose, TensorProto as P
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
a, b = onnx.load(f'{src}/llafazani_text.onnx'), onnx.load(f'{src}/llafazani_decoder.onnx'); V = json.load(open(f'{src}/vocab.json')); print('opset', [o.version for o in a.opset_import], [o.version for o in b.opset_import], 'ir', a.ir_version, b.ir_version)
packs, paces = [np.load(f'{src}/{n}.npy').reshape(510, 256) for n in ('agon', 'dardan')], [0.9, 0.91]
if len(sys.argv) > 3:
    K = np.fromfile(sys.argv[3], np.float32).reshape(-1, 510, 256)
    for i in (16, 21, 35): packs.append(K[i]); paces.append(0.9)
a, b = compose.add_prefix(a, 't_'), compose.add_prefix(b, 'd_'); g = h.make_graph([], 'tijarvis-sq', [], []); C = lambda n, v, t: g.initializer.append(nh.from_array(np.array(v, t), n)); N = lambda op, i, o, **k: h.make_node(op, i, o, **k)
C('packs', np.stack(packs).reshape(-1, 256), 'f4'); C('paces', paces, 'f4'); C('i510', [510], 'i8'); C('i509', [509], 'i8'); C('i3', [3], 'i8'); C('i2', [2], 'i8'); C('i1', [1], 'i8'); C('i0', [0], 'i8'); C('nine', [9], 'i8'); C('i4', [4], 'i8'); C('big', [2**62], 'i8'); C('t_pitch', [1], 'f4')
before = [N('Shape', ['x'], ['shape']), N('Gather', ['shape', 'i1'], ['T'], axis=0), N('Sub', ['T', 'i3'], ['T3']), N('Min', ['T3', 'i509'], ['nth']), N('Mul', ['sid', 'i510'], ['row0']), N('Add', ['row0', 'nth'], ['row']), N('Gather', ['packs', 'row'], ['style'], axis=0), N('Identity', ['style'], ['t_style']), N('Identity', ['style'], ['d_style']),
  N('Gather', ['paces', 'sid'], ['pace']), N('Div', ['pace', 'length_scale'], ['fast']), N('Expand', ['fast', 'shape'], ['t_speed']), N('Identity', ['x'], ['t_input_ids']),
  N('Equal', ['x', 'i1'], ['semi']), N('Equal', ['x', 'i2'], ['colon']), N('Or', ['semi', 'colon'], ['stop']), N('Where', ['stop', 'nine', 'i0'], ['t_min_frames'])]
# every sentence is read after a short word ("sot."), so he does not hesitate at the start. Only LEAD frames of it are turned into sound, and those are cut away.
LEAD = 6; C('lead', [LEAD], 'i8'); C('axis2', [2], 'i8'); C('leadcut', [(LEAD + 2) * 600], 'i8')   # two frames more: the last breath of its t
mid = [N('Slice', ['t_durations', 'i0', 'i4', 'i0'], ['first']), N('ReduceSum', ['first', 'i0'], ['frames'], keepdims=1), N('Sub', ['frames', 'lead'], ['skip']), N('Mul', ['skip', 'i2'], ['skip2']),
  N('Slice', ['t_asr', 'skip', 'big', 'axis2'], ['d_asr']), N('Slice', ['t_F0', 'skip2', 'big', 'i1'], ['d_F0']), N('Slice', ['t_N', 'skip2', 'big', 'i1'], ['d_N']), N('Shape', ['d_asr'], ['ashape']), N('Gather', ['ashape', 'i2'], ['F'], axis=0), N('Cast', ['F'], ['d_valid'], to=P.FLOAT)]
after = [N('Slice', ['d_waveform', 'leadcut', 'big', 'i0'], ['y'])]
g.node.extend([*before, *a.graph.node, *mid, *b.graph.node, *after]); g.initializer.extend([*a.graph.initializer, *b.graph.initializer])
F = lambda n, t, s: h.make_tensor_value_info(n, t, s); g.input.extend([F('x', P.INT64, [1, 'T']), F('x_length', P.INT64, [1]), F('noise_scale', P.FLOAT, [1]), F('length_scale', P.FLOAT, [1]), F('noise_scale_w', P.FLOAT, [1]), F('sid', P.INT64, [1])]); g.output.append(F('y', P.FLOAT, ['L']))
O = {o.domain: o for o in a.opset_import}
for o in b.opset_import: assert o.domain not in O or O[o.domain].version == o.version, 'the two pieces speak different versions'; O[o.domain] = o
m = h.make_model(g, opset_imports=list(O.values()), ir_version=max(a.ir_version, b.ir_version), producer_name='TiJarvis')
for k, v in dict(model_type='vits', comment='llafazani kokoro-shqip, Apache-2.0', language='Albanian', frontend='characters', add_blank=0, n_speakers=len(packs), sample_rate=24000, punctuation=' ', blank_id=0, bos_id=0, eos_id=0, pad_id=0, use_eos_bos=1).items(): e = m.metadata_props.add(); e.key = k; e.value = str(v)
onnx.save(m, f'{out}/model.onnx')
MARK = dict(zip(';:,.!?', '①②③④⑤⑥'))   # the engine would cut the text at a real full stop
open(f'{out}/tokens.txt', 'w').write(''.join(f'{MARK.get(c, c)} {i}\n' for c, i in sorted(V.items(), key=lambda x: x[1]))); print(os.path.getsize(f'{out}/model.onnx'), len(V))
