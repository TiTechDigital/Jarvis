// What his eyes do with a picture. It runs beside the window, so nothing there has to wait for it.
// A picture is looked at once and forgotten. Only points, boxes and names come out of here.
import * as V from '../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs';
const at = (f) => new URL('../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.' + f, import.meta.url).href;
const files = { wasmLoaderPath: at('js'), wasmBinaryPath: at('wasm') }, eyes = {};
const MAKE = {
  face: [V.FaceLandmarker, { numFaces: 3 }], body: [V.PoseLandmarker, { numPoses: 2 }],
  hands: [V.GestureRecognizer, { numHands: 2, minHandDetectionConfidence: .55, minTrackingConfidence: .55 }], things: [V.ObjectDetector, { scoreThreshold: .4, maxResults: 10 }],
};
const flat = (l, keys) => { const o = new Float32Array(l.length * keys.length); l.forEach((p, i) => keys.forEach((k, j) => { o[i * keys.length + j] = p[k]; })); return o; };
const pairs = (l) => Uint16Array.from(l.flatMap((c) => [c.start, c.end]));
const READ = {
  face: (e, p, t) => e.detectForVideo(p, t).faceLandmarks.map((l) => flat(l, ['x', 'y', 'z'])),
  body: (e, p, t) => e.detectForVideo(p, t).landmarks.map((l) => flat(l, ['x', 'y', 'z', 'visibility'])),
  hands: (e, p, t) => { const r = e.recognizeForVideo(p, t); return r.landmarks.map((l, i) => ({ points: flat(l, ['x', 'y', 'z']), sign: r.gestures[i]?.[0]?.categoryName || 'None', sure: r.gestures[i]?.[0]?.score || 0, side: r.handedness[i]?.[0]?.categoryName || '' })); },
  things: (e, p, t) => e.detectForVideo(p, t).detections.map((d) => ({ name: d.categories[0].categoryName, sure: d.categories[0].score, box: [d.boundingBox.originX / p.width, d.boundingBox.originY / p.height, d.boundingBox.width / p.width, d.boundingBox.height / p.height] })),
};

// ---- movement: how much each small field of the picture changed since the last look ----------
const W = 64, H = 36, small = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }); let before = null;
function movement(p) {
  small.drawImage(p, 0, 0, W, H); const d = small.getImageData(0, 0, W, H).data, now = new Float32Array(W * H), map = new Uint8Array(W * H); let all = 0;
  for (let i = 0; i < now.length; i++) { now[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; if (before) all += now[i] - before[i]; } all /= now.length;   // a lamp or a cloud changes everything at once, that is no movement
  let n = 0, x = 0, y = 0; if (before) for (let i = 0; i < now.length; i++) { const k = Math.abs(now[i] - before[i] - all) - 9; if (k > 0) { map[i] = Math.min(255, k * 8); n++; x += i % W; y += Math.floor(i / W); } }
  before = now; return { much: n / now.length, at: n ? [(x / n + .5) / W, (y / n + .5) / H] : null, map };
}

let factory = null, last = 0, queue = Promise.resolve(), many = 2;
async function load(kind, model) {
  if (!eyes[kind]) {
    if (!factory) { await import(files.wasmLoaderPath); factory = self.ModuleFactory; } self.ModuleFactory = factory;   // the engine takes it away each time
    const [E, o] = MAKE[kind]; eyes[kind] = await E.createFromOptions(files, { baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate: 'CPU' }, runningMode: 'VIDEO', ...o, ...(kind === 'hands' ? { numHands: many } : {}) });
  }
  return kind === 'face' ? { net: pairs(V.FaceLandmarker.FACE_LANDMARKS_TESSELATION), lines: pairs(V.FaceLandmarker.FACE_LANDMARKS_CONTOURS) } : {};
}
onmessage = ({ data: m }) => {
  if (m.t === 'load') queue = queue.then(async () => { try { const t0 = performance.now(), x = await load(m.kind, m.model); postMessage({ t: 'loaded', kind: m.kind, ms: performance.now() - t0, ...x }); } catch (e) { postMessage({ t: 'failed', kind: m.kind, why: String(e?.message || e) }); } });
  // As long as he sees fewer hands than he looks for, he searches the whole picture again each time, and that is the slow part.
  else if (m.t === 'many') queue = queue.then(async () => { if (many === m.n) return; many = m.n; try { await eyes.hands?.setOptions({ numHands: many }); } catch (e) { postMessage({ t: 'seen', at: performance.now(), why: 'number of hands: ' + String(e?.message || e) }); } });
  else if (m.t === 'drop') queue = queue.then(() => { eyes[m.kind]?.close(); delete eyes[m.kind]; });
  else if (m.t === 'look') queue = queue.then(() => {
    const t = last = Math.max(last + 1, m.at), r = { t: 'seen', at: m.at, kind: m.kind }, t0 = performance.now();
    try { if (m.move) r.move = movement(m.picture); if (m.kind && eyes[m.kind]) r.data = READ[m.kind](eyes[m.kind], m.picture, t); } catch (e) { r.why = String(e?.message || e); } finally { m.picture.close(); }
    r.ms = performance.now() - t0; postMessage(r);
  });
};
