"""Trains Jarvis's own brain on this computer. No graphics card needed, about half an hour on four cores.

  python train.py <folder with MiniLM onnx> <MASSIVE en-US.jsonl> <output folder>

The base is all-MiniLM-L6-v2 (Apache 2.0), a small network that already knows English. It learns three things here:
what a sentence asks for, which words are names, numbers and places, and to keep its sense of which sentences mean the same."""
import sys, json, time, pathlib, re
import numpy as np, onnx, jax, jax.numpy as jnp, optax
from onnx import numpy_helper as nh, helper as oh, TensorProto as TP
from lessons import INTENTS, SLOTS, lessons, massive, clean
BASE, MASSIVE, OUT = map(pathlib.Path, sys.argv[1:4]); HOURS = float(sys.argv[4]) if len(sys.argv) > 4 else 1; H, HEADS, L = 384, 12, 6
TAGS = ['O'] + [p + s for s in SLOTS for p in ('B-', 'I-')]
VOCAB = {w: i for i, w in enumerate((BASE / 'vocab.txt').read_text().split('\n')) if w}

def pieces(word):
    """WordPiece, the way BERT cuts words up. app/mind/words.js does exactly the same."""
    out = []
    for w in re.findall(r"\w+|[^\w\s]", word):
        i = 0; cur = []
        while i < len(w):
            j = len(w)
            while j > i and ('##' if i else '') + w[i:j] not in VOCAB: j -= 1
            if j == i: cur = [VOCAB['[UNK]']]; break
            cur.append(VOCAB[('##' if i else '') + w[i:j]]); i = j
        out += cur
    return out
def encode(ws, n=32):
    ids, tag, prev = [101], [0], None
    for w, s in ws:
        for k, p in enumerate(pieces(w)): ids.append(p); tag.append(0 if not s else TAGS.index(('I-' if prev == s or k else 'B-') + s))
        prev = s
    return ids[:n - 1] + [102], tag[:n - 1] + [0]

# ---- the base network, read from its ONNX file ------------------------------------------
model = onnx.load(BASE / 'model.onnx'); init = {i.name: nh.to_array(i) for i in model.graph.initializer}
mat = sorted((k for k in init if k.startswith('onnx::MatMul_') and init[k].ndim == 2), key=lambda k: int(k.split('_')[1])); assert len(mat) == 6 * L
W = lambda k: jnp.array(init[k]); enc = lambda i, k: W(f'encoder.layer.{i}.{k}')
params = dict(word=W('embeddings.word_embeddings.weight'), pos=W('embeddings.position_embeddings.weight')[:32], typ=W('embeddings.token_type_embeddings.weight')[0], ln=(W('embeddings.LayerNorm.weight'), W('embeddings.LayerNorm.bias')), layers=[])
for i in range(L):
    q, k, v, o, f1, f2 = (W(m) for m in mat[i * 6:i * 6 + 6])
    params['layers'].append(dict(q=(q, enc(i, 'attention.self.query.bias')), k=(k, enc(i, 'attention.self.key.bias')), v=(v, enc(i, 'attention.self.value.bias')), o=(o, enc(i, 'attention.output.dense.bias')), n1=(enc(i, 'attention.output.LayerNorm.weight'), enc(i, 'attention.output.LayerNorm.bias')), f1=(f1, enc(i, 'intermediate.dense.bias')), f2=(f2, enc(i, 'output.dense.bias')), n2=(enc(i, 'output.LayerNorm.weight'), enc(i, 'output.LayerNorm.bias'))))
key = jax.random.PRNGKey(3); ka, kb, kc = jax.random.split(key, 3)
params['h'] = (jax.random.normal(ka, (H, H)) * .03, jnp.zeros(H)); params['intent'] = (jax.random.normal(kb, (H, len(INTENTS))) * .02, jnp.zeros(len(INTENTS))); params['tag'] = (jax.random.normal(kc, (H, len(TAGS))) * .02, jnp.zeros(len(TAGS)))
def norm(x, p): m = x.mean(-1, keepdims=True); return (x - m) / jnp.sqrt(((x - m) ** 2).mean(-1, keepdims=True) + 1e-12) * p[0] + p[1]
lin = lambda x, p: x @ p[0] + p[1]
def drop(x, r, k): return x if k is None else x * jax.random.bernoulli(k, 1 - r, x.shape) / (1 - r)
def body(p, ids, mask, k=None):
    B, T = ids.shape; ks = [None] * (2 * L + 1) if k is None else list(jax.random.split(k, 2 * L + 1))
    x = drop(norm(p['word'][ids] + p['pos'][:T] + p['typ'], p['ln']), .1, ks[-1]); bias = (1 - mask[:, None, None, :]) * -1e4
    sp = lambda y: y.reshape(B, T, HEADS, H // HEADS).transpose(0, 2, 1, 3)
    for i, l in enumerate(p['layers']):
        a = jax.nn.softmax(sp(lin(x, l['q'])) @ sp(lin(x, l['k'])).transpose(0, 1, 3, 2) / np.sqrt(H // HEADS) + bias, -1)
        x = norm(x + drop(lin((a @ sp(lin(x, l['v']))).transpose(0, 2, 1, 3).reshape(B, T, H), l['o']), .1, ks[2 * i]), l['n1'])
        x = norm(x + drop(lin(jax.nn.gelu(lin(x, l['f1']), approximate=False), l['f2']), .1, ks[2 * i + 1]), l['n2'])
    return x
def mean(x, mask): return (x * mask[..., None]).sum(1) / mask.sum(1, keepdims=True)
def heads(p, x, mask, k=None): z = mean(x, mask); return lin(drop(jnp.tanh(lin(z, p['h'])), .2, k), p['intent']), lin(x, p['tag']), z

if __name__ == '__main__':
    data = lessons(MASSIVE); data = [(encode(ws), INTENTS.index(lab)) for ws, lab in data]
    print(len(data), 'sentences', jax.devices(), flush=True)
    base = jax.tree.map(lambda x: x, {k: params[k] for k in ('word', 'pos', 'typ', 'ln', 'layers')}); teach = jax.jit(lambda i, m: mean(body(base, i, m), m))
    def batches(rows, size, rng=None):
        o = sorted(range(len(rows)), key=lambda i: (len(rows[i][0][0]) + (rng.random() * 3 if rng is not None else 0))); g = [o[i:i + size] for i in range(0, len(o), size)]
        if rng is not None: g = [x for x in g if len(x) == size]; rng.shuffle(g)
        for ix in g:
            n = max(len(rows[i][0][0]) for i in ix); n = next(t for t in (8, 12, 16, 24, 32) if t >= n); ids, tg, m = (np.zeros((len(ix), n), t) for t in (np.int32, np.int32, np.float32))
            for r, i in enumerate(ix): a, b = rows[i][0]; ids[r, :len(a)] = a; tg[r, :len(b)] = b; m[r, :len(a)] = 1
            yield ids, tg, m, np.array([rows[i][1] for i in ix]), ix
    SIZE, EPOCHS = 64, 3; steps = len(data) // SIZE * EPOCHS
    sched = optax.warmup_cosine_decay_schedule(0, 1, 150, steps, .02)
    # The word table and first layers already know English. They move little, the new parts move a lot.
    speed = {k: jax.tree.map(lambda _: ('slow' if k in ('word', 'pos', 'typ', 'ln') else 'new' if k in ('h', 'intent', 'tag') else 'mid'), v) for k, v in params.items()}
    speed['layers'] = [jax.tree.map(lambda _: 'slow' if i < 2 else 'mid', l) for i, l in enumerate(params['layers'])]
    adam = lambda lr: optax.chain(optax.clip_by_global_norm(1.), optax.adamw(lambda s: sched(s) * lr, weight_decay=.01))
    opt = optax.multi_transform({'slow': optax.set_to_zero(), 'mid': adam(6e-5), 'new': adam(1.2e-3)}, speed); st = opt.init(params)
    def loss(p, ids, tg, m, y, t, k):
        a, b = jax.random.split(k); x = body(p, ids, m, a); it, tl, z = heads(p, x, m, b)
        li = optax.softmax_cross_entropy(it, jax.nn.one_hot(y, len(INTENTS)) * .95 + .05 / len(INTENTS)).mean()
        ls = (optax.softmax_cross_entropy_with_integer_labels(tl, tg) * m).sum() / m.sum()
        same = 1 - ((z / jnp.linalg.norm(z, axis=1, keepdims=True)) * (t / jnp.linalg.norm(t, axis=1, keepdims=True))).sum(1).mean()
        return li + ls + 1.5 * same, (li, ls, same)
    @jax.jit
    def step(p, st, ids, tg, m, y, t, k): (_, aux), g = jax.value_and_grad(loss, has_aux=True)(p, ids, tg, m, y, t, k); u, st = opt.update(g, st, p); return optax.apply_updates(p, u), st, aux
    rng = np.random.default_rng(1); n = 0; t0 = time.time(); run = np.zeros(3)
    for ep in range(EPOCHS):
        for ids, tg, m, y, _ in batches(data, SIZE, rng):
            key, k = jax.random.split(key); params, st, aux = step(params, st, ids, tg, m, y, teach(ids, m), k); run = run * .97 + np.array([float(a) for a in aux]) * .03; n += 1
            if n % 50 == 0: print(f'{n}/{steps} {time.time() - t0:.0f}s intent {run[0]:.3f} words {run[1]:.3f} meaning {run[2]:.3f}', flush=True)
            if time.time() - t0 > HOURS * 3600: break
    OUT.mkdir(parents=True, exist_ok=True); np.savez(OUT / 'weights.npz', **{'/'.join(str(getattr(q, 'key', getattr(q, 'idx', q))) for q in path): np.array(v) for path, v in jax.tree_util.tree_flatten_with_path(params)[0]}); print('saved', flush=True)
