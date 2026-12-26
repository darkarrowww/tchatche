/* Whisper dans le navigateur, pour l'IA locale sans compte. */
const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
let stt;

const progress = kind => {
  const files = {};
  return p => {
    if (p.status !== 'progress' || !p.total) return;
    files[p.file] = [p.loaded, p.total];
    const [a, b] = Object.values(files).reduce((s, f) => [s[0] + f[0], s[1] + f[1]], [0, 0]);
    postMessage({ progress: a / b, kind });
  };
};
const loadSTT = () => (stt ??= import(TRANSFORMERS).then(({ pipeline }) =>
  pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'q8', device: 'wasm', progress_callback: progress('stt') })
).catch(e => { stt = null; throw e; }));

onmessage = async ({ data }) => {
  const { id, op } = data;
  try {
    if (op === 'loadSTT') { await loadSTT(); postMessage({ id }); }
    if (op === 'hear') postMessage({ id, text: (await (await loadSTT())(data.audio)).text.trim() });
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
