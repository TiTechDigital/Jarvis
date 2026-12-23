"""Picks general sentences for his night school, so that training on your words never makes him forget the basics.

  python training/basics.py data/en-US.jsonl > basics.jsonl && node training/basics.js basics.jsonl"""
import json, random, sys
from lessons import INTENTS, lessons, massive
r = random.Random(7); own = lessons(sys.argv[1], seed=99, each=120, others=1500); real = [(ws, lab) for ws, lab in massive(sys.argv[1], 'train') if lab]
r.shuffle(own); r.shuffle(real); want = dict(open=90, search=70, close=45, timer_set=45, weather=45, focus=40); out = []
for lab in INTENTS[1:]: out += [x for x in own if x[1] == lab][:want.get(lab, 28)]
other = [x for x in own if x[1] == 'other'][:450] + [x for x in real if x[1] == 'other'][:550]
for ws, lab in out + other: print(json.dumps(dict(said=' '.join(w for w, _ in ws), intent=lab)))
