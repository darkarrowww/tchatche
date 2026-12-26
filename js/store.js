import { MISSIONS } from './content.js';

const KEY = 'tchatche.v1';
const blank = () => ({
  theme: 'dark',
  user: { name: '', level: 'moyen', tone: 'street', ready: false },
  ai: { mode: 'none', key: '', model: '' },
  voice: { out: 'auto', v: 2, rate: 0.95, handsFree: true, subtitles: true },
  chats: {}, done: {}, words: [], days: {}
});

let state = blank();
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) state = merge(saved);
} catch { /* stockage indisponible : on repart de zéro */ }

function merge(s) {
  const b = blank();
  if (s.voice && !s.voice.v && s.voice.out === 'device') s.voice = { ...s.voice, out: 'auto', v: 2 };
  return { ...b, ...s, user: { ...b.user, ...s.user }, ai: { ...b.ai, ...s.ai }, voice: { ...b.voice, ...s.voice } };
}

export const get = () => state;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
export function reset() { state = blank(); save(); }

export function exportData() {
  const copy = structuredClone(state);
  copy.ai.key = '';
  return JSON.stringify(copy, null, 1);
}
export function importData(text) {
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object' || !Array.isArray(d.words) || typeof d.chats !== 'object') throw new Error('format');
  const key = state.ai.key;
  state = merge(d);
  if (key) state.ai.key = key;
  save();
}

/* Jours */
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function today() {
  return (state.days[dayKey()] ??= { review: false, msgs: 0, call: 0 });
}
export const GOAL_MSGS = 6;
export const GOAL_CALL = 120;
export const steps = (d = state.days[dayKey()] || { review: false, msgs: 0, call: 0 }) =>
  ({ review: d.review, chat: d.msgs >= GOAL_MSGS, call: d.call >= GOAL_CALL });
const active = d => !!d && Object.values(steps(d)).some(Boolean);
export function streak() {
  const d = new Date();
  if (!active(state.days[dayKey(d)])) d.setDate(d.getDate() - 1);
  let n = 0;
  while (active(state.days[dayKey(d)])) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* Conversations */
export const chat = id => (state.chats[id] ??= { msgs: [], goals: [] });
export const nextMission = () => MISSIONS.find(m => !state.done[m.id]) || MISSIONS[0];

/* Carnet : répétition espacée en 6 boîtes */
const GAPS = [0, 1, 3, 7, 16, 35];
const DAY = 864e5;
export function addWord(en, fr) {
  en = String(en || '').trim(); fr = String(fr || '').trim();
  if (!en || !fr || state.words.some(w => w.en.toLowerCase() === en.toLowerCase())) return false;
  state.words.unshift({ en, fr, box: 0, due: Date.now() });
  save();
  return true;
}
export function removeWord(en) { state.words = state.words.filter(w => w.en !== en); save(); }
export const dueWords = () => state.words.filter(w => w.due <= Date.now()).sort((a, b) => a.due - b.due);
export function grade(w, ok) {
  w.box = ok ? Math.min(w.box + 1, GAPS.length - 1) : 0;
  const start = new Date(); start.setHours(4, 0, 0, 0);
  w.due = ok ? start.getTime() + GAPS[w.box] * DAY : Date.now();
  save();
}
