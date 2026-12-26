/* Voix Piper dans le navigateur : 22 Mo par accent, gardés sur l'appareil après le premier chargement. */
import * as ort from '../vendor/ort.wasm.min.mjs';
import { phonemize } from '../vendor/phonemizer.js';
import { IDS } from './phonemes.js';

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
const LANG = { uk: 'en-gb-x-rp', us: 'en-us' };
const RATE = 22050;
const models = {};
const queue = [];
let running = false;

async function bigFile(url, onProgress) {
  let store = null;
  try { store = await caches.open('voix-1'); const hit = await store.match(url); if (hit) return await hit.arrayBuffer(); } catch { /* cache indisponible */ }
  const r = await fetch(url);
  if (!r.ok) throw new Error('téléchargement ' + r.status);
  const total = +r.headers.get('content-length') || 22e6, parts = [];
  const reader = r.body.getReader();
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; onProgress(Math.min(1, got / total));
  }
  const blob = new Blob(parts);
  try { await store?.put(url, new Response(blob)); } catch { /* place insuffisante */ }
  return blob.arrayBuffer();
}
const load = accent => (models[accent] ??= (async () => {
  const url = new URL(`../vendor/voix-${accent}.onnx`, import.meta.url).href;
  const file = await bigFile(url, p => postMessage({ accent, progress: p }));
  const s = await ort.InferenceSession.create(file, { executionProviders: ['wasm'] });
  await synth(s, accent, 'Hey.', 0, 1);
  return s;
})().catch(e => { delete models[accent]; throw e; }));

async function toIds(text, accent) {
  let ph = '';
  for (const part of text.split(/([,.!?;:]+\s*)/)) {
    if (!part) continue;
    ph += /^[,.!?;:]/.test(part) ? part[0] + ' ' : (await phonemize(part, LANG[accent])).join(' ');
  }
  const ids = [1, 0];
  for (const c of ph.trim()) if (c in IDS) ids.push(IDS[c], 0);
  ids.push(2);
  return ids;
}
async function synth(s, accent, text, sid, speed) {
  const ids = await toIds(text, accent);
  const out = await s.run({
    input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new ort.Tensor('float32', Float32Array.of(0.5, 1.05 / speed, 0.6), [3]),
    sid: new ort.Tensor('int64', BigInt64Array.of(BigInt(sid)), [1])
  });
  const pcm = Float32Array.from(out[s.outputNames[0]].data);
  let max = 0; for (const x of pcm) max = Math.max(max, Math.abs(x));
  const g = 0.85 / Math.max(max, 0.05);
  for (let i = 0; i < pcm.length; i++) pcm[i] *= g;
  return pcm;
}
async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const j = queue.shift();
    try {
      const s = await load(j.accent);
      if (j.op === 'load') postMessage({ id: j.id });
      else { const pcm = await synth(s, j.accent, j.text, j.sid, j.speed); postMessage({ id: j.id, pcm, rate: RATE }, [pcm.buffer]); }
    } catch (e) { postMessage({ id: j.id, error: String(e?.message || e) }); }
    await new Promise(r => setTimeout(r));
  }
  running = false;
}
onmessage = ({ data }) => {
  if (data.op === 'drop') {
    for (let i = queue.length - 1; i >= 0; i--) if (data.ids.includes(queue[i].id)) postMessage({ id: queue.splice(i, 1)[0].id, error: 'annulé' });
    return;
  }
  queue.push(data); pump();
};
