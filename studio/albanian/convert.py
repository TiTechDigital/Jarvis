# convert.py <model folder or whisper.cpp file> <out> <size> <longest text>: turns a Whisper model into the two files his hearing reads
import json, re, sys, os, runpy, torch, whisper, onnx
from safetensors import safe_open
CTX = int(sys.argv[4]) if len(sys.argv) > 4 else 448   # how many pieces of words fit into one sentence: what is not needed only costs time
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True); sys.path.insert(0, os.getcwd())
if src.endswith('.bin'):
    import ggml; h, _, T = ggml.read(src); dims = whisper.model.ModelDimensions(h['mels'], h['actx'], h['astate'], h['ahead'], h['alayer'], h['vocab'], CTX, h['tstate'], h['thead'], h['tlayer']); sd = {k: torch.from_numpy(a.copy()) for k, (_, a) in T.items()}
    sd['decoder.positional_embedding'] = sd['decoder.positional_embedding'][:CTX].clone()
    for k in ('encoder.conv1.bias', 'encoder.conv2.bias'): sd[k] = sd[k].reshape(-1)
else:
    c = json.load(open(f'{src}/config.json'))
    dims = whisper.model.ModelDimensions(n_mels=c['num_mel_bins'], n_audio_ctx=c['max_source_positions'], n_audio_state=c['d_model'], n_audio_head=c['encoder_attention_heads'], n_audio_layer=c['encoder_layers'], n_vocab=c['vocab_size'], n_text_ctx=CTX, n_text_state=c['d_model'], n_text_head=c['decoder_attention_heads'], n_text_layer=c['decoder_layers'])
    print(dims)
    R = [(r'^model\.', ''), (r'\.layers\.', '.blocks.'), (r'encoder_attn_layer_norm', 'cross_attn_ln'), (r'self_attn_layer_norm', 'attn_ln'), (r'encoder_attn', 'cross_attn'), (r'self_attn', 'attn'), (r'\.q_proj', '.query'), (r'\.k_proj', '.key'), (r'\.v_proj', '.value'), (r'\.out_proj', '.out'), (r'\.fc1', '.mlp.0'), (r'\.fc2', '.mlp.2'), (r'blocks\.(\d+)\.final_layer_norm', r'blocks.\1.mlp_ln'), (r'embed_positions\.weight', 'positional_embedding'), (r'decoder\.embed_tokens', 'decoder.token_embedding'), (r'encoder\.layer_norm', 'encoder.ln_post'), (r'decoder\.layer_norm', 'decoder.ln')]
    sd = {}
    with safe_open(f'{src}/model.safetensors', 'pt') as f:
        for k in f.keys():
            if k.startswith('proj_out'): continue
            n = k
            for a, b in R: n = re.sub(a, b, n)
            sd[n] = f.get_tensor(k).float()
            if n == 'decoder.positional_embedding': sd[n] = sd[n][:CTX].clone()
model = whisper.model.Whisper(dims); miss = model.load_state_dict(sd, strict=False); print(miss); assert not miss.unexpected_keys and all('mask' in k or 'alignment' in k for k in miss.missing_keys)
del sd; whisper.load_model = lambda *a, **k: model
real = torch.onnx.export
def export(*a, **k):
    try: return real(*a, dynamo=False, **k)
    except TypeError: return real(*a, **k)
torch.onnx.export = export
import onnxruntime.quantization as Q
from onnx import numpy_helper as nh
quant = Q.quantize_dynamic
def flat(file):
    """At the end he compares with the whole list of words, turned on its side. The other way round it can be made small as well."""
    m = onnx.load(file); g = m.graph; T = {i.name: i for i in g.initializer}; by = {o: n for n in g.node for o in n.output}; takes = {}
    for n in g.node:
        for x in n.input: takes.setdefault(x, []).append(n)
    for n in [n for n in g.node if n.op_type == 'MatMul']:
        w = by[n.input[0]].input[0] if n.input[0] in by and by[n.input[0]].op_type == 'Identity' else n.input[0]
        if w not in T or n.input[1] not in by or by[n.input[1]].op_type != 'Transpose': continue
        turn, back = by[n.input[1]], takes[n.output[0]][0]; assert back.op_type == 'Transpose' and len(takes[n.output[0]]) == 1
        g.initializer.append(nh.from_array(nh.to_array(T[w]).T.copy(), 'words_turned')); n.input[0], n.input[1], n.output[0] = turn.input[0], 'words_turned', back.output[0]; g.node.remove(back)
        for x in [y for y in g.node if (y is turn or (y.op_type == 'Identity' and y.input[0] == w))]:
            if not any(x.output[0] in z.input for z in g.node): g.node.remove(x)
    onnx.save(m, file)
def small(**k):
    if 'decoder' in k['model_input']: flat(k['model_input'])
    return quant(**{**k, 'op_types_to_quantize': ['MatMul', 'Gather'] if 'decoder' in k['model_input'] else ['MatMul']})
Q.quantize_dynamic = small
script = os.path.abspath('export-onnx.py'); os.chdir(out); sys.argv = ['export-onnx.py', '--model', sys.argv[3] if len(sys.argv) > 3 else 'turbo']; runpy.run_path(script, run_name='__main__')
