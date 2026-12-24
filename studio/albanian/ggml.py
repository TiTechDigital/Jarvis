# Reads a whisper.cpp file: the numbers of the model under their own names.
import struct, numpy as np
def read(path):
    b = open(path, 'rb').read(); p = 0
    def i32(n=1):
        nonlocal p; v = struct.unpack_from('<%di' % n, b, p); p += 4 * n; return v if n > 1 else v[0]
    assert i32() == 0x67676d6c; h = dict(zip(['vocab','actx','astate','ahead','alayer','tctx','tstate','thead','tlayer','mels','ftype'], i32(11)))
    m, f = i32(2); p += 4 * m * f; words = []
    for _ in range(i32()): n = i32(); words.append(b[p:p + n]); p += n
    T = {}
    while p < len(b):
        nd, nl, t = i32(3); d = i32(nd); d = (d,) if nd == 1 else d; name = b[p:p + nl].decode(); p += nl; shape = d[::-1]; n = int(np.prod(d))
        if t == 0: a = np.frombuffer(b, '<f4', n, p); p += 4 * n
        elif t == 1: a = np.frombuffer(b, '<f2', n, p).astype('f4'); p += 2 * n
        elif t == 8:
            q = np.frombuffer(b, np.dtype([('s', '<f2'), ('q', 'i1', 32)]), n // 32, p); a = (q['s'].astype('f4')[:, None] * q['q'].astype('f4')).reshape(-1); p += 34 * (n // 32)
        else: raise SystemExit('type %d' % t)
        T[name] = (t, a.reshape(shape))
    return h, words, T
if __name__ == '__main__':
    import sys, collections; h, w, T = read(sys.argv[1]); print(h, len(w), len(T)); print(collections.Counter(t for t, _ in T.values())); print([(k, t, a.shape) for k, (t, a) in list(T.items())[:12]])
