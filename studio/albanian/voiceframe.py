# voiceframe.py : takes the numbers out of the joined Albanian voice and notes in which of the author's two files each of them lies
# python -I voiceframe.py <folder with the pieces> <folder with the joined model> <app/voice/sq-voice>
import sys, onnx, json, gzip, hashlib, os
src, made, out = sys.argv[1:4]; F = [open(f'{src}/llafazani_{n}.onnx', 'rb').read() for n in ('text', 'decoder')]; raw = open(f'{made}/model.onnx', 'rb').read(); found = []; stays = 0
for w, f, pre in ((1, F[0], 't_'), (2, F[1], 'd_')):
    p = 0; q = 0
    for i in onnx.load_from_string(f).graph.initializer:
        b = i.raw_data
        if len(b) < 256: stays += len(b); continue
        at = f.find(b, p); at = at if at >= 0 else f.find(b); to = raw.find(b, q); to = to if to >= 0 else raw.find(b); assert at >= 0 and to >= 0, i.name; p = at + len(b); q = to + len(b); found.append([to, w, at, len(b)])
found.sort(); parts = []; frame = b''; at = 0
for to, w, a, n in found:
    if to < at: continue
    if to > at: parts.append([0, len(frame), to - at]); frame += raw[at:to]
    parts.append([w, a, n]); at = to + n
if at < len(raw): parts.append([0, len(frame), len(raw) - at]); frame += raw[at:]
back = b''.join((frame if w == 0 else F[w - 1])[a:a + n] for w, a, n in parts); assert back == raw
open(f'{out}/frame.gz', 'wb').write(gzip.compress(frame, 9, mtime=0)); json.dump({'whole': hashlib.sha256(raw).hexdigest(), 'parts': parts}, open(f'{out}/map.json', 'w'), separators=(',', ':')); open(f'{out}/tokens.txt', 'w').write(open(f'{made}/tokens.txt').read())
print(len(parts), 'pieces,', stays, 'small bytes stay, frame', len(frame), 'packed', os.path.getsize(f'{out}/frame.gz'))
