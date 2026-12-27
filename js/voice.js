import { get } from './store.js';
import { FRIENDS } from './content.js';
import { transcribe as groqSTT, AIError } from './ai.js';
import { clipFor } from './clips.js';
import { judge, holdFor, silenceFor, pauseFor } from './turns.js';

/* ---------- Contexte audio ---------- */
let ctx = null, live = 0;
/* Ne changer le type que s'il est différent : le réécrire coupe le son en cours sur iPhone. */
const session = type => { try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch { /* Safari seulement */ } };
const Ctx = window.AudioContext || window.webkitAudioContext;
/** À appeler pendant un appui. */
export function unlock() {
  session(live ? 'play-and-record' : 'playback');
  if (!ctx || ctx.state === 'closed') ctx = new Ctx();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
async function awake(c, ms = 600) {
  if (c.state !== 'running') await Promise.race([c.resume().catch(() => {}), new Promise(r => setTimeout(r, ms))]);
  return c.state === 'running';
}
/* Une appli iPhone qui revient au premier plan garde parfois un contexte muet : on repart d'un neuf. */
document.addEventListener('visibilitychange', () => { if (document.hidden && !live && ctx) { hush(); ctx.close().catch(() => {}); ctx = null; } });

/* ---------- File de lecture sans trou ---------- */
class Queue {
  constructor(c) { this.c = c; this.at = 0; this.nodes = new Set(); this.closed = false; this.done = new Promise(r => { this.finish = r; }); this.out = c.createGain(); this.out.connect(c.destination); }
  push(buffer, rate = 1) {
    if (this.dead) return;
    const n = this.c.createBufferSource(); n.buffer = buffer; n.playbackRate.value = rate; n.connect(this.out);
    this.at = Math.max(this.at, this.c.currentTime + 0.03);
    n.start(this.at); this.at += buffer.duration / rate + 0.09;
    this.nodes.add(n);
    n.onended = () => { this.nodes.delete(n); if (this.closed && !this.nodes.size) this.finish(); };
  }
  end() { this.closed = true; if (!this.nodes.size) this.finish(); return this.done; }
  stop() {
    if (this.dead) return; this.dead = true;
    const t = this.c.currentTime;
    this.out.gain.setValueAtTime(1, t); this.out.gain.linearRampToValueAtTime(0, t + 0.04);
    this.nodes.forEach(n => { try { n.stop(t + 0.05); } catch { /* déjà fini */ } });
    this.finish();
  }
}

/* ---------- Voix Piper ---------- */
let worker = null, seq = 0;
const waiting = new Map(), watchers = new Set(), ready = new Set(), loading = {};
function ask(data) {
  if (!worker) {
    worker = new Worker(new URL('./tts-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: d }) => {
      if ('progress' in d) return watchers.forEach(f => f(d));
      const p = waiting.get(d.id); waiting.delete(d.id);
      if (p) d.error ? p.no(new AIError('voice', d.error)) : p.ok(d);
    };
    worker.onerror = () => { waiting.forEach(p => p.no(new AIError('voice', 'La voix ne se charge pas.'))); waiting.clear(); worker = null; ready.clear(); };
  }
  const id = ++seq;
  const job = new Promise((ok, no) => waiting.set(id, { ok, no }));
  job.id = id; worker.postMessage({ ...data, id });
  return job;
}
const accentOf = friend => (FRIENDS[friend] || FRIENDS.june).accentVoice;
export const voiceReady = friend => ready.has(accentOf(friend));
/** Télécharge la voix une seule fois. onProgress reçoit 0 à 1. */
export async function loadVoice(friend, onProgress) {
  const accent = accentOf(friend), f = d => d.accent === accent && onProgress?.(d.progress);
  watchers.add(f);
  try { await (loading[accent] ??= ask({ op: 'load', accent }).catch(e => { delete loading[accent]; throw e; })); ready.add(accent); }
  finally { watchers.delete(f); }
}
const made = new Map();
/** Texte → son. Les dernières phrases restent en mémoire, donc réécouter est immédiat. */
function synth(text, friend) {
  const f = FRIENDS[friend] || FRIENDS.june, speed = get().voice.rate / 0.95, key = [friend, speed, text].join('|');
  let job = made.get(key);
  if (!job) {
    const raw = ask({ op: 'say', accent: f.accentVoice, sid: f.sid, text, speed });
    job = raw.then(({ pcm, rate }) => { const b = new AudioBuffer({ length: pcm.length, numberOfChannels: 1, sampleRate: rate }); b.copyToChannel(pcm, 0); return b; });
    job.id = raw.id; job.catch(() => made.delete(key));
    made.set(key, job);
    if (made.size > 40) made.delete(made.keys().next().value);
  }
  return job;
}
const drop = jobs => { const ids = jobs.map(j => j.id).filter(id => waiting.has(id)); if (ids.length) worker?.postMessage({ op: 'drop', ids }); };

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
const SPOKEN = { ngl: 'not gonna lie', rn: 'right now', fr: 'for real', idk: "I don't know", tbh: 'to be honest', omg: 'oh my god', wyd: 'what you doing', imo: 'in my opinion', btw: 'by the way', lol: '', lmao: '' };
const clean = t => t.replace(/\b(ngl|rn|fr|idk|tbh|omg|wyd|imo|btw|lol|lmao)\b/gi, m => SPOKEN[m.toLowerCase()]).replace(/[\p{Extended_Pictographic}\u200d\ufe0f*_~`]/gu, '').replace(/\s+/g, ' ').trim();

export const sentences = t => {
  const out = [];
  for (const p of clean(t).match(/[^.!?…]+[.!?…]*\s*/g) || []) {
    const x = p.trim();
    if (!/[a-z0-9]/i.test(x)) continue;
    if (out.length && out.at(-1).length < 12) out[out.length - 1] += ' ' + x; else out.push(x);
  }
  return out;
};

/* ---------- Bouton Écouter ---------- */
const files = new Map();
const clipData = url => {
  if (!files.has(url)) files.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(e => { files.delete(url); throw e; }));
  return files.get(url);
};
/** Prépare un son à l'avance pour qu'il parte dès l'appui. */
export function warm(text, friend) {
  const clip = clipFor(text);
  if (clip) clipData(clip).catch(() => {});
  else if (get().voice.out === 'auto' && voiceReady(friend)) sentences(text).forEach(p => synth(p, friend).catch(() => {}));
}

let current = null, alive = null;
const busy = () => speechSynthesis.speaking || speechSynthesis.pending;
export function hush() {
  if ('speechSynthesis' in window && busy()) speechSynthesis.cancel();
  current?.(); current = null;
}
export const SAMPLE = 'Hey! This is how I sound. Pretty good, right?';

export async function say(text, friend, onProgress) {
  const cut = 'speechSynthesis' in window && busy();
  hush();
  let stopped = false, q = null;
  const halt = current = () => { stopped = true; q?.stop(); };
  const c = unlock(), { out, rate } = get().voice;
  const clip = text === SAMPLE && out !== 'auto' ? null : clipFor(text);
  if (clip) {
    try {
      const [data, on] = await Promise.all([clipData(clip), awake(c)]);
      if (stopped) return;
      if (on) {
        const b = await new Promise((ok, no) => c.decodeAudioData(data.slice(0), ok, no));
        if (stopped) return;
        q = new Queue(c); q.push(b, 1);
        return await q.end();
      }
    } catch { if (stopped) return; }
    return playFile(clip, rate / 0.95);
  }
  const parts = sentences(text);
  if (!parts.length) return;
  if (out === 'auto') {
    try {
      if (!voiceReady(friend)) await loadVoice(friend, onProgress);
      if (stopped) return;
      if (!await awake(c)) throw new AIError('voice', 'Le téléphone a bloqué le son. Appuie encore une fois.');
      const jobs = parts.map(p => synth(p, friend));
      jobs.forEach(j => j.catch(() => {}));
      q = new Queue(c);
      for (const j of jobs) { const b = await j; if (stopped) return; q.push(b); }
      return await q.end();
    } catch (e) { if (stopped) return; if (/bloqué/.test(e.message)) throw e; q?.stop(); }
  }
  if (!('speechSynthesis' in window)) throw new AIError('voice', 'Aucune voix disponible sur ce navigateur.');
  /* Un cancel() suivi aussitôt d'un speak() est ignoré par plusieurs téléphones : on ne patiente que dans ce cas. */
  if (cut) await new Promise(r => setTimeout(r, 120));
  if (stopped) return;
  const f = FRIENDS[friend] || FRIENDS.june, line = parts.join(' ');
  let r = await utter(line, f, rate, pickVoice(f));
  if (r === 'silent') r = await utter(line, f, rate, null);
  if (r === 'silent') throw new AIError('voice', 'Aucune voix n\'a démarré. Vérifie ta connexion et réessaie.');
  if (current === halt) current = null;
}
/** Secours : lecteur classique, si le contexte audio refuse de démarrer. */
function playFile(url, rate) {
  return new Promise((ok, no) => {
    const a = new Audio(url); a.playbackRate = rate;
    const stop = current; current = () => { stop?.(); a.pause(); ok(); };
    a.onended = ok; a.onerror = () => no(new AIError('voice', 'Le son ne se charge pas. Vérifie ta connexion.'));
    a.play().catch(() => no(new AIError('voice', 'Le téléphone a bloqué le son. Appuie encore une fois.')));
  });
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

/* ---------- Micro : un message dicté ---------- */
export class Recorder {
  async open() {
    this.stream = await openMic();
    live++;
    unlock();
  }
  record() {
    return new Promise((ok, no) => {
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(this.stream, type ? { mimeType: type } : {}), chunks = [], t0 = performance.now();
      rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.onerror = () => no(new AIError('mic', 'L\'enregistrement a échoué.'));
      rec.onstop = () => { clearTimeout(max); this.stop = null; ok(performance.now() - t0 < 400 ? null : new Blob(chunks, { type: rec.mimeType })); };
      this.stop = () => rec.state !== 'inactive' && rec.stop();
      const max = setTimeout(() => this.stop?.(), 60000);
      rec.start(250);
    });
  }
  close() { if (this.stream) live--; this.stop?.(); this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; if (!live) session('playback'); }
}
async function openMic() {
  if (!navigator.mediaDevices?.getUserMedia) throw new AIError('mic', 'Ce navigateur ne donne pas accès au micro.');
  session('play-and-record');
  try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { throw new AIError('mic', e?.name === 'NotFoundError' ? 'Aucun micro détecté.' : 'Le micro est bloqué. Autorise-le pour ce site dans ton navigateur.'); }
}

let ears = null, earSeq = 0;
const heard = new Map();
/** Son → texte. Groq si branché, sinon Whisper dans le navigateur. */
export async function hear(blob, signal) {
  if (get().ai.mode === 'groq') return groqSTT(blob, signal);
  const src = await unlock().decodeAudioData(await blob.arrayBuffer());
  const off = new OfflineAudioContext(1, Math.ceil(src.duration * 16000), 16000);
  const n = off.createBufferSource(); n.buffer = src; n.connect(off.destination); n.start();
  const audio = (await off.startRendering()).getChannelData(0);
  if (!ears) {
    ears = new Worker(new URL('./voice-worker.js', import.meta.url), { type: 'module' });
    ears.onmessage = ({ data: d }) => { const p = heard.get(d.id); if (!p) return; heard.delete(d.id); d.error ? p.no(new AIError('voice', 'L\'écoute locale ne se charge pas.')) : p.ok(d.text); };
  }
  return new Promise((ok, no) => { const id = ++earSeq; heard.set(id, { ok, no }); ears.postMessage({ id, op: 'hear', audio }); });
}
export function wav(samples, rate) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true);
  b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Blob([b], { type: 'audio/wav' });
}

/* ---------- Appel ----------
   Le micro reste ouvert tout du long. Quand tu te tais, on envoie. Si tu reprends avant la réponse,
   on annule et on recolle les deux morceaux. Si tu parles pendant la réponse, elle s'arrête.
   Si tu hésites, on te laisse du temps (phase « wait »), puis elle repose sa question. */
export class Call {
  constructor(on) { this.on = on; this.phase = 'idle'; this.pre = []; this.utter = []; this.talking = false; this.run = 0; this.quiet = 0; this.spoken = 0; this.job = null; this.idle = 0; this.nudges = 0; this.held = null; }
  set(phase) { if (!this.dead) { this.phase = phase; this.idle = 0; this.on.phase(phase); } }
  async open() {
    const first = unlock();
    this.stream = await openMic();
    if (this.dead) return this.close();
    live++; this.counted = true;
    /* Ouvrir le micro change la fréquence du son sur iPhone : contexte neuf, sinon ça grésille. */
    const fresh = new Ctx();
    if (await awake(fresh)) { first.close().catch(() => {}); ctx = fresh; } else fresh.close().catch(() => {});
    const c = this.c = ctx;
    await c.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
    this.src = c.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(c, 'mic', { numberOfInputs: 1, numberOfOutputs: 1 });
    const mute = c.createGain(); mute.gain.value = 0;
    this.src.connect(this.node).connect(mute).connect(c.destination);
    this.vad = new Worker(new URL('./vad-worker.js', import.meta.url), { type: 'module' });
    await new Promise((ok, no) => {
      const bad = () => no(new AIError('mic', 'La détection de voix ne se charge pas. Vérifie ta connexion.'));
      this.vad.onerror = bad;
      this.vad.onmessage = ({ data }) => { if (data.ready) ok(); else if (data.error) bad(); };
    });
    if (this.dead) return this.close();
    this.vad.onmessage = ({ data }) => this.frame(data);
    this.node.port.onmessage = ({ data }) => this.vad.postMessage(data, [data.buffer]);
    try { this.lock = await navigator.wakeLock?.request('screen'); } catch { /* facultatif */ }
  }
  frame({ p, frame }) {
    if (this.dead || this.phase === 'idle') return;
    let e = 0; for (const x of frame) e += x * x;
    this.on.level(this.phase === 'speak' ? 0 : Math.min(1, Math.sqrt(e / 512) * 9));
    const over = this.phase === 'speak';
    if (!this.talking) {
      this.pre.push(frame); while (this.pre.length > (over ? 32 : 16)) this.pre.shift();
      this.run = p > (over ? 0.8 : 0.5) ? this.run + 1 : 0;
      /* Pour lui couper la parole il faut parler un quart de seconde, sinon un bruit suffirait. */
      if (this.run >= (over ? 8 : 3)) this.begin();
      else if (!this.run && (this.phase === 'listen' || this.phase === 'wait')) this.still();
      return;
    }
    this.utter.push(frame);
    if (p > 0.35) { this.quiet = 0; this.spoken++; } else this.quiet++;
    if (get().voice.handsFree && this.quiet >= pauseFor(get().user.level)) this.end();
    else if (this.utter.length > 1400) this.end();
  }
  /** Personne ne parle : elle patiente, puis relance. Le temps se compte en paquets de 32 ms. */
  still() {
    const { level } = get().user;
    const limit = this.phase === 'wait' ? holdFor(this.held.turn, level) : silenceFor(this.nudges, this.on.asked(), level);
    if (++this.idle * 32 < limit) return;
    if (this.phase === 'wait') this.send(); else this.work(job => this.nudge('', job));
  }
  /** Répond sans attendre davantage à ce qui a déjà été dit. */
  send() { const h = this.held; if (h) this.work(job => this.respond(h.text, h.turn, job)); }
  begin() {
    this.talking = true; this.quiet = 0; this.spoken = (this.utter.length ? this.spoken : 0) + this.run; this.run = 0; this.held = null;
    if (this.phase === 'speak') { this.cancel(); this.utter = []; }
    else if (this.phase === 'think') this.cancel();
    this.utter.push(...this.pre); this.pre = [];
    this.set('hear');
  }
  /** Fin de phrase : automatique, ou bouton. */
  end(byHand = false) {
    if (!this.talking) return;
    this.talking = false;
    if (this.spoken < 5 && this.utter.length < 40) { this.utter = []; return this.set('listen'); }
    this.work(job => this.answer(job, byHand));
  }
  cancel() { this.job?.abort(); this.job = null; this.q?.stop(); this.q = null; }
  /** Un tour de Maya, annulé dès que tu reprends la parole. */
  async work(task) {
    const job = this.job = new AbortController();
    this.held = null; this.set('think');
    try { await task(job); }
    catch (e) {
      if (job.signal.aborted || this.dead) return;
      this.cancel(); this.utter = []; this.set('idle'); this.on.error(e);
    }
  }
  async answer(job, byHand) {
    const all = new Float32Array(this.utter.length * 512);
    this.utter.forEach((f, i) => all.set(f, i * 512));
    const text = await hear(wav(all, 16000), job.signal);
    if (job.signal.aborted) return;
    if (!/[a-z0-9]/i.test(text)) { this.utter = []; this.job = null; return this.set('listen'); }
    const turn = judge(text, { spoken: this.spoken });
    this.on.heard(text);
    if (!byHand && holdFor(turn, get().user.level)) { this.job = null; this.held = { text, turn }; return this.set('wait'); }
    await this.respond(text, turn, job);
  }
  respond(text, turn, job) {
    if (turn.kind === 'hesitation') return this.nudge(text, job);
    return this.voice(this.on.reply(text, job.signal, turn), job, () => { this.utter = []; this.nudges = 0; this.on.commit(text, turn); });
  }
  /** Elle repose sa question, plus simplement à chaque fois. */
  nudge(text, job) {
    const level = Math.min(this.nudges + 1, 3);
    return this.voice(this.on.nudge(level, text, job.signal), job, () => { this.utter = []; this.nudges++; this.on.nudged(); });
  }
  /** Lit des phrases qui arrivent au fur et à mesure. */
  async voice(stream, job = (this.job = new AbortController()), onStart = () => {}) {
    const q = this.q = new Queue(this.c), jobs = [];
    job.signal.addEventListener('abort', () => drop(jobs));
    let chain = Promise.resolve(), started = false, failed = null;
    const start = () => { if (!started) { started = true; onStart(); this.set('speak'); } };
    for await (const s of stream) {
      if (job.signal.aborted) return;
      for (const part of sentences(s)) {
        const j = synth(part, this.on.friend); jobs.push(j); j.catch(() => {});
        chain = chain.then(async () => {
          const b = await j;
          if (job.signal.aborted) return;
          start(); this.on.line(s, part); q.push(b);
        }).catch(e => { failed ??= e; });
      }
    }
    await chain;
    if (job.signal.aborted) return;
    if (failed && !started) throw failed;
    start();
    await q.end();
    if (job.signal.aborted || this.dead) return;
    this.job = null; this.pre = []; this.run = 0;
    this.on.finished(); this.set('listen');
  }
  close() {
    this.dead = true; this.cancel();
    if (this.counted) { live--; this.counted = false; }
    this.vad?.terminate(); this.src?.disconnect(); this.node?.disconnect();
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    this.lock?.release?.().catch(() => {});
    if (ctx && !live) { ctx.close().catch(() => {}); ctx = null; session('playback'); }
  }
}
