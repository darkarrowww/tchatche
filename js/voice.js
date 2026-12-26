import { get } from './store.js';
import { FRIENDS } from './content.js';
import { transcribe as groqSTT, speech as groqTTS, AIError } from './ai.js';
import { clipFor } from './clips.js';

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
const session = type => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* Safari seulement */ } };
export function unlock() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}
/* Tout le son passe par un seul lecteur <audio>. L'iPhone le lit comme de la musique,
   et une fois lancé par un geste il accepte les phrases suivantes. */
const player = new Audio();
player.preload = 'auto';
const SILENCE = 'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA';
/** À appeler pendant un appui, quand le son ne sera prêt que plus tard. */
export function prime() {
  session(live ? 'play-and-record' : 'playback');
  player.src = SILENCE;
  player.play().catch(() => {});
  if (get().voice.out === 'device' && 'speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance('hi'); u.volume = 0; u.rate = 2; u.lang = 'en-US';
    speechSynthesis.speak(u);
  }
}
/** Lit un fichier jusqu'au bout. Rejette si le téléphone refuse ou si la lecture n'avance pas. */
function playUrl(url, rate = 1) {
  return new Promise((ok, no) => {
    let over = false;
    const finish = err => {
      if (over) return; over = true;
      clearInterval(watch); player.onended = player.onerror = null;
      err ? no(err) : ok();
    };
    const t0 = Date.now(); let last = 0, moved = t0;
    const watch = setInterval(() => {
      if (player.currentTime !== last) { last = player.currentTime; moved = Date.now(); }
      if (Date.now() - moved > 6000) { player.pause(); finish(new AIError('voice', 'Le son reste bloqué.')); }
    }, 250);
    player.onended = () => finish();
    player.onerror = () => finish(new AIError('voice', 'Le fichier audio ne se charge pas.'));
    current = () => { player.pause(); finish(); };
    player.src = url;
    player.playbackRate = player.defaultPlaybackRate = rate;
    player.play().catch(e => { if (e.name !== 'AbortError') finish(new AIError('voice', 'Le téléphone a bloqué le son. Appuie encore une fois.')); });
  });
}
async function playBlob(blob, rate) {
  const url = URL.createObjectURL(blob);
  try { await playUrl(url, rate); } finally { URL.revokeObjectURL(url); }
}
function wav(samples, rate) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true);
  b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Blob([b], { type: 'audio/wav' });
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
let current = null, alive = null;
const busy = () => speechSynthesis.speaking || speechSynthesis.pending;
export function hush() {
  if ('speechSynthesis' in window && busy()) speechSynthesis.cancel();
  current?.(); current = null;
}
const SPOKEN = { ngl: 'not gonna lie', rn: 'right now', fr: 'for real', idk: "I don't know", tbh: 'to be honest', omg: 'oh my god', wyd: 'what you doing', imo: 'in my opinion', btw: 'by the way', lol: '', lmao: '' };
const clean = t => t.replace(/\b(ngl|rn|fr|idk|tbh|omg|wyd|imo|btw|lol|lmao)\b/gi, m => SPOKEN[m.toLowerCase()]).replace(/[\p{Extended_Pictographic}\u200d\ufe0f*_~`]/gu, '').replace(/\s+/g, ' ').trim();

const chunks = (t, max) => (t.match(/[^.!?]+[.!?]*\s*/g) || [t]).flatMap(p => {
  const out = []; let line = '';
  for (const w of p.trim().split(' ')) { if ((line + ' ' + w).length > max) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; }
  return [...out, line].filter(Boolean);
});
let groqOff = 0;
export const SAMPLE = 'Hey! This is how I sound. Pretty good, right?';

/** Ordre : voix enregistrée, puis moteur choisi, puis voix de l'appareil. */
export async function say(text, friend) {
  const cut = 'speechSynthesis' in window && busy();
  hush();
  const f = FRIENDS[friend] || FRIENDS.june, { out, rate } = get().voice;
  let stopped = false;
  current = () => { stopped = true; };
  const guard = () => { if (!stopped) current = () => { stopped = true; }; return stopped; };
  const chain = async (parts, make, speed) => {
    const jobs = parts.map(make);
    jobs.forEach(j => j.catch(() => {}));
    for (const job of jobs) {
      const blob = await job;
      if (stopped) return;
      const stop = playBlob(blob, speed), halt = current;
      current = () => { stopped = true; halt?.(); };
      await stop;
      if (stopped) return;
    }
  };
  session(live ? 'play-and-record' : 'playback');

  const clip = text === SAMPLE && out !== 'auto' ? null : clipFor(text);
  if (clip) {
    try { return await playUrl(clip, rate / 0.95); } catch { if (guard()) return; }
  }
  text = clean(text);
  if (!text) return;
  if (out === 'kokoro') {
    return chain(chunks(text, 300), async p => { const r = await ask('say', { text: p, voice: f.kokoro, speed: rate }); return wav(r.audio, r.rate); }, 1);
  }
  if (out === 'auto' && get().ai.mode === 'groq' && Date.now() > groqOff) {
    try { return await chain(chunks(text, 190), p => groqTTS(p, f.orpheus), rate / 0.95); }
    catch (e) { groqOff = Date.now() + (e.kind === 'limit' ? 6e4 : 36e5); if (guard()) return; }
  }
  if (!('speechSynthesis' in window)) throw new AIError('voice', 'Aucune voix disponible ici. Active Kokoro dans les réglages.');
  /* Un cancel() suivi aussitôt d'un speak() est ignoré par plusieurs téléphones : on ne patiente que dans ce cas. */
  if (cut) await new Promise(r => setTimeout(r, 120));
  if (stopped) return;
  let r = await utter(text, f, rate, pickVoice(f));
  if (r === 'silent') r = await utter(text, f, rate, null);
  if (r === 'silent') throw new AIError('voice', groqOff > Date.now()
    ? 'La voix Groq ne répond pas. Vérifie dans ta console Groq si Orpheus demande une validation, ou active Kokoro dans les réglages.'
    : 'Ton appareil n\'a lancé aucune voix. Active Kokoro dans Réglages, « Voix de tes amis ».');
}
/** Lance une phrase. Renvoie 'silent' si la voix ne démarre jamais, sinon 'ok'. */
function utter(text, f, speed, voice) {
  return new Promise(done => {
    const u = alive = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || f.accent; u.rate = speed;
    let guard, over = false;
    const finish = r => { if (over) return; over = true; clearTimeout(guard); clearTimeout(start); if (alive === u) alive = null; done(r); };
    const start = setTimeout(() => { speechSynthesis.cancel(); setTimeout(() => finish('silent'), 120); }, 3000);
    u.onstart = () => { clearTimeout(start); guard = setTimeout(() => finish('ok'), 4000 + text.length * 130 / speed); };
    u.onend = () => finish('ok');
    u.onerror = e => finish(['canceled', 'interrupted'].includes(e.error) ? 'ok' : 'silent');
    current = () => finish('ok');
    speechSynthesis.resume();
    speechSynthesis.speak(u);
  });
}
/* Écouter */
let live = 0;
export class Recorder {
  async open() {
    session('play-and-record');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new AIError('mic', 'Ce navigateur ne donne pas accès au micro.');
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { throw new AIError('mic', e?.name === 'NotFoundError' ? 'Aucun micro détecté.' : 'Le micro est bloqué. Autorise-le pour ce site dans ton navigateur.'); }
    live++;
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
  close() { if (this.stream) live--; this.cancel?.(); this.src?.disconnect(); this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; }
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
