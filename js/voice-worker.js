/* Whisper (écoute) et Kokoro (voix) dans le navigateur, hors du fil principal. */
const KOKORO = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js';
const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
let tts, stt;

const progress = kind => {
  const files = {};
  return p => {
    if (p.status !== 'progress' || !p.total) return;
    files[p.file] = [p.loaded, p.total];
    const [a, b] = Object.values(files).reduce((s, f) => [s[0] + f[0], s[1] + f[1]], [0, 0]);
    postMessage({ progress: a / b, kind });
  };
};
const loadTTS = () => (tts ??= import(KOKORO).then(({ KokoroTTS }) =>
  KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm', progress_callback: progress('tts') })
).catch(e => { tts = null; throw e; }));
const loadSTT = () => (stt ??= import(TRANSFORMERS).then(({ pipeline }) =>
  pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'q8', device: 'wasm', progress_callback: progress('stt') })
).catch(e => { stt = null; throw e; }));

onmessage = async ({ data }) => {
  const { id, op } = data;
  try {
    if (op === 'loadTTS') { await loadTTS(); postMessage({ id }); }
    if (op === 'loadSTT') { await loadSTT(); postMessage({ id }); }
    if (op === 'say') {
      const a = await (await loadTTS()).generate(data.text, { voice: data.voice, speed: data.speed });
      postMessage({ id, audio: a.audio, rate: a.sampling_rate }, [a.audio.buffer]);
    }
    if (op === 'hear') postMessage({ id, text: (await (await loadSTT())(data.audio)).text.trim() });
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
