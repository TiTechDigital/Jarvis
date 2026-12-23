// Where every plate sits on a standing figure, for whole.py.
import { bones, stand, boneOf, glove, fingers, join, scaled, GLOVE } from '../../app/ui/suit.js'; import { writeFileSync } from 'fs';
const at = bones(stand(0)), g = glove(fingers([.42, .5, .55, .6], .55), 1), H = at.hand.map((b) => join(b, scaled(GLOVE))); for (const k in g) at[k] = H.flatMap((b, i) => g[k].map((e) => ({ ...join(b, e), i }))); writeFileSync('out/bones.json', JSON.stringify(at));
