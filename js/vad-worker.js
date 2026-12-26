/* Silero : dit, 31 fois par seconde, si quelqu'un parle. */
import * as ort from '../vendor/ort.wasm.min.mjs';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
const sr = new ort.Tensor('int64', BigInt64Array.of(16000n), []);
let state = new ort.Tensor('float32', new Float32Array(256), [2, 1, 128]);
const input = new Float32Array(576);
const ready = ort.InferenceSession.create(new URL('../vendor/silero.onnx', import.meta.url).href, { executionProviders: ['wasm'] });
ready.then(() => postMessage({ ready: true }), e => postMessage({ error: String(e) }));
let last = Promise.resolve();
onmessage = ({ data }) => {
  last = last.then(async () => {
    const s = await ready;
    input.copyWithin(0, 512); input.set(data, 64);
    const o = await s.run({ input: new ort.Tensor('float32', input.slice(), [1, 576]), state, sr });
    state = o.stateN;
    postMessage({ p: o.output.data[0], frame: data }, [data.buffer]);
  }).catch(() => {});
};
