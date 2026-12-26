import { get } from './store.js';
import { FRIENDS } from './content.js';
import { transcribe as groqSTT, AIError } from './ai.js';

/* Moteurs locaux */
let worker, seq = 0;
const waiting = new Map();
const watchers = new Set();
function ask(op, data = {}) {
  if (!worker) {
    worker = new Worker(new URL('./voice-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: d }) => {
      if ('progress' in d) return watchers.forEach(f => f(d));
      const p = waiting.get(d.id); waiting.delete(d.id);
      if (p) d.error ? p.no(new AIError('voice', 'La voix locale n\'a pas pu se charger. Vérifie ta connexion.')) : p.ok(d);
    };
    worker.onerror = () => {
      waiting.forEach(p => p.no(new AIError('voice', 'La voix locale ne marche pas sur ce navigateur.')));
      waiting.clear(); worker = null;
    };
  }
  return new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no }); worker.postMessage({ id, op, ...data }); });
}
export async function preload(kind, onProgress) {
  const f = d => d.kind === kind && onProgress(d.progress);
  watchers.add(f);
  try { await ask(kind === 'tts' ? 'loadTTS' : 'loadSTT'); } finally { watchers.delete(f); }
}

/* Audio partagé, débloqué par un geste (obligatoire sur iPhone) */
let ctx;
export function unlock() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume();
  if ('speechSynthesis' in window && !speechSynthesis.speaking) {
    const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u);
  }
  return ctx;
}

/* Parler */
const FEMALE = /female|samantha|kate|serena|martha|stephanie|karen|moira|susan|hazel|zira|aria|jenny|libby|sonia|allison|ava|joelle|nicky/i;
const MALE = /\bmale\b|daniel|arthur|oliver|george|ryan|thomas|david|mark|guy|alex|aaron|fred|evan|nathan|tom\b|gordon|rishi/i;
function pickVoice(f) {
  const all = speechSynthesis.getVoices().filter(v => v.lang.replace('_', '-').toLowerCase().startsWith('en'));
  const score = v => (v.lang.replace('_', '-') === f.accent ? 4 : 0)
    + ((f.gender === 'f' ? FEMALE : MALE).test(v.name) ? 3 : 0)
    - ((f.gender === 'f' ? MALE : FEMALE).test(v.name) ? 3 : 0)
    + (/enhanced|premium|natural|google/i.test(v.name) ? 1 : 0);
  return all.sort((a, b) => score(b) - score(a))[0];
}
let current = null;
export function hush() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  current?.(); current = null;
}
const SPOKEN = { ngl: 'not gonna lie', rn: 'right now', fr: 'for real', idk: "I don't know", tbh: 'to be honest', omg: 'oh my god', wyd: 'what you doing', imo: 'in my opinion', btw: 'by the way', lol: '', lmao: '' };
const clean = t => t.replace(/\b(ngl|rn|fr|idk|tbh|omg|wyd|imo|btw|lol|lmao)\b/gi, m => SPOKEN[m.toLowerCase()]).replace(/[\p{Extended_Pictographic}\u200d\ufe0f*_~`]/gu, '').replace(/\s+/g, ' ').trim();

export async function say(text, friend, { slow = false } = {}) {
  hush();
  text = clean(text);
  if (!text) return;
  const f = FRIENDS[friend] || FRIENDS.june;
  const speed = get().voice.rate * (slow ? 0.75 : 1);
  let stopped = false;
  current = () => { stopped = true; };
  if (get().voice.out === 'kokoro') {
    const parts = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
    const jobs = parts.map(p => ask('say', { text: p, voice: f.kokoro, speed }));
    jobs.forEach(j => j.catch(() => {}));
    for (const job of jobs) {
      const { audio, rate } = await job;
      if (stopped) return;
      await play(audio, rate);
      if (stopped) return;
    }
    return;
  }
  if (!('speechSynthesis' in window)) throw new AIError('voice', 'Ce navigateur n\'a pas de voix. Active la voix Kokoro dans les réglages.');
  await new Promise(done => {
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(f);
    if (v) u.voice = v;
    u.lang = v?.lang || f.accent; u.rate = speed;
    const guard = setTimeout(done, 4000 + text.length * 130 / speed);
    const end = () => { clearTimeout(guard); done(); };
    u.onend = u.onerror = end; current = end;
    speechSynthesis.speak(u);
  });
}
function play(samples, rate) {
  return new Promise(done => {
    const c = unlock(), b = c.createBuffer(1, samples.length, rate), s = c.createBufferSource();
    b.copyToChannel(samples, 0); s.buffer = b; s.connect(c.destination);
    const flag = current;
    s.onended = done;
    current = () => { flag?.(); try { s.stop(); } catch {} done(); };
    s.start();
  });
}

/* Écouter */
export class Recorder {
  async open() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new AIError('mic', 'Ce navigateur ne donne pas accès au micro.');
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { throw new AIError('mic', e?.name === 'NotFoundError' ? 'Aucun micro détecté.' : 'Le micro est bloqué. Autorise-le pour ce site dans ton navigateur.'); }
    const c = unlock();
    this.node = c.createAnalyser(); this.node.fftSize = 1024;
    this.src = c.createMediaStreamSource(this.stream); this.src.connect(this.node);
    this.buf = new Float32Array(this.node.fftSize);
    this.floor = 0.01;
  }
  level() {
    this.node.getFloatTimeDomainData(this.buf);
    let s = 0; for (const x of this.buf) s += x * x;
    return Math.sqrt(s / this.buf.length);
  }
  /** Enregistre jusqu'à stop(), ou jusqu'à un silence si auto. Renvoie null si rien n'a été dit. */
  record({ auto = false, onLevel = () => {} } = {}) {
    return new Promise((ok, no) => {
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(this.stream, type ? { mimeType: type } : {});
      const chunks = [], t0 = performance.now();
      let spoke = 0, lastVoice = t0, cancelled = false, prev = t0;
      rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.onerror = () => no(new AIError('mic', 'L\'enregistrement a échoué.'));
      rec.onstop = () => { clearInterval(timer); onLevel(0); this.stop = this.cancel = null; ok(cancelled || spoke < 250 ? null : new Blob(chunks, { type: rec.mimeType })); };
      this.stop = () => rec.state !== 'inactive' && rec.stop();
      this.cancel = () => { cancelled = true; this.stop?.(); };
      const timer = setInterval(() => {
        const now = performance.now(), l = this.level(), dt = now - prev; prev = now;
        const talking = l > Math.max(0.012, this.floor * 2.8);
        if (talking) { spoke += dt; lastVoice = now; } else this.floor = this.floor * 0.95 + l * 0.05;
        onLevel(Math.min(1, l * 9));
        if (now - t0 > 60000 || (auto && spoke > 250 && now - lastVoice > 1500)) this.stop?.();
      }, 60);
      rec.start(250);
    });
  }
  close() { this.cancel?.(); this.src?.disconnect(); this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; }
}

const NOISE = /^(thank you\.?|thanks for watching[.!]?|you|\.|bye\.?|\[.*\]|\(.*\))$/i;
export async function hear(blob) {
  let text;
  if (get().ai.mode === 'groq') text = await groqSTT(blob);
  else {
    const c = unlock(), src = await c.decodeAudioData(await blob.arrayBuffer());
    const off = new OfflineAudioContext(1, Math.ceil(src.duration * 16000), 16000);
    const n = off.createBufferSource(); n.buffer = src; n.connect(off.destination); n.start();
    text = (await ask('hear', { audio: (await off.startRendering()).getChannelData(0) })).text;
  }
  return blob.size < 12000 && NOISE.test(text) ? '' : text.replace(/^\[.*\]$/, '').trim();
}
