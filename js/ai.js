import { get } from './store.js';
import { FRIENDS, LEVELS, PRO } from './content.js';
import { LIVES, lifeNow } from './lives.js';

const GROQ = 'https://api.groq.com/openai/v1';
const CHAT_PREF = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
/* Exemple bilingue : sans lui, Whisper traduit en silence les mots dits en français. */
const HINT = "Yo, so I was at the, euh, le marché with my boys, and I lost mes clés, bro. Comment on dit ça ? Je sais plus. I was trop content, no cap, it was lowkey fire.";
const STT_PREF = ['whisper-large-v3-turbo', 'whisper-large-v3'];
export const LOCAL_MODEL = 'Qwen3.5-2B';
const WEBLLM = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js';

export class AIError extends Error { constructor(kind, msg) { super(msg); this.kind = kind; } }
export const ready = () => { const a = get().ai; return a.mode === 'local' || (a.mode === 'groq' && !!a.key); };
export const canRunLocal = async () => {
  try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; }
};

function explain(status) {
  if (status === 401) return new AIError('key', 'Ta clé Groq est refusée. Vérifie-la dans les réglages.');
  if (status === 429) return new AIError('limit', 'Limite gratuite de Groq atteinte. Attends une minute. Si ça continue, c\'est la limite du jour : reviens demain.');
  if (status === 404) return new AIError('model', 'Ce modèle n\'existe plus chez Groq. Choisis-en un autre dans les réglages.');
  return new AIError('server', `L'IA n'a pas répondu (erreur ${status}). Réessaie.`);
}
async function groq(path, opts, key = get().ai.key) {
  let r;
  try {
    r = await fetch(GROQ + path, { ...opts, headers: { ...opts?.headers, Authorization: `Bearer ${key}` }, signal: opts?.signal || AbortSignal.timeout(45000) });
  } catch (e) { if (opts?.signal?.aborted) throw e; throw new AIError('net', 'Pas de réponse. Vérifie ta connexion et réessaie.'); }
  if (!r.ok) throw explain(r.status);
  return r.json();
}

/** Teste une clé et renvoie les modèles de conversation disponibles. */
export async function checkKey(key) {
  const ids = (await groq('/models', {}, key)).data.map(m => m.id);
  const chat = ids.filter(id => !/whisper|orpheus|guard|tts|safeguard/i.test(id));
  chat.sort((a, b) => rank(a) - rank(b));
  if (!chat.length) throw new AIError('model', 'Aucun modèle de conversation disponible avec cette clé.');
  return chat;
}
const rank = id => { const i = CHAT_PREF.indexOf(id); return i < 0 ? 99 : i; };

/* IA locale (WebGPU) */
let engine = null, loading = null;
export const localLoaded = () => !!engine;
export function loadLocal(onProgress = () => {}) {
  if (engine) return Promise.resolve(engine);
  return (loading ??= (async () => {
    const adapter = navigator.gpu && await navigator.gpu.requestAdapter();
    if (!adapter) throw new AIError('gpu', 'Ce navigateur ne peut pas faire tourner l\'IA en local. Utilise Groq.');
    const lib = await import(WEBLLM);
    const quant = adapter.features.has('shader-f16') ? 'q4f16_1' : 'q4f32_1';
    engine = await lib.CreateMLCEngine(`${LOCAL_MODEL}-${quant}-MLC`, { initProgressCallback: p => onProgress(p.progress) });
    return engine;
  })().catch(e => { throw e instanceof AIError ? e : new AIError('gpu', 'Le chargement de l\'IA locale a échoué. Recharge la page ou passe par Groq.'); })
    .finally(() => { loading = null; }));
}

const resting = new Map();
const rest = (id, status) => resting.set(id, Date.now() + (status === 429 ? 30e3 : 10 * 60e3));
/** Modèles à essayer, celui choisi en premier, ceux qui ont atteint leur limite à la fin. */
function order(pref) {
  const list = [...new Set([pref === CHAT_PREF ? get().ai.model : '', ...pref])].filter(Boolean), now = Date.now();
  return list.sort((a, b) => ((resting.get(a) || 0) > now) - ((resting.get(b) || 0) > now));
}

async function complete(messages, schema, name, pref = CHAT_PREF) {
  const { mode } = get().ai;
  if (mode === 'local') {
    const e = await loadLocal();
    const r = await e.chat.completions.create({
      messages, temperature: 0.7, max_tokens: 500,
      response_format: { type: 'json_object', schema: JSON.stringify(schema) },
      extra_body: { enable_thinking: false }
    });
    return parse(r.choices[0].message.content);
  }
  const send = id => {
    const oss = id.includes('gpt-oss');
    return groq('/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: id, messages, temperature: 0.7, max_completion_tokens: 1400,
        ...(oss ? { reasoning_effort: 'low' } : {}),
        response_format: oss ? { type: 'json_schema', json_schema: { name, strict: true, schema } } : { type: 'json_object' }
      })
    });
  };
  let r, err;
  for (const id of order(pref)) {
    try { r = await send(id); break; }
    catch (e) { err = e; if (!['limit', 'model', 'server'].includes(e.kind)) throw e; rest(id, e.kind === 'limit' ? 429 : 500); }
  }
  if (!r) throw err;
  return parse(r.choices?.[0]?.message?.content);
}
function parse(text) {
  try { return JSON.parse(String(text).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[^{]*/, '').replace(/[^}]*$/, '')); }
  catch { throw new AIError('format', 'Réponse illisible. Renvoie ton message.'); }
}

const str = { type: 'string' };
const obj = props => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const arr = items => ({ type: 'array', items });
const NOTES = obj({
  street: str,
  french: arr(obj({ fr: str, en: str })),
  corrections: arr(obj({ wrong: str, right: str, why: str })),
  goals_done: arr({ type: 'integer' })
});
const TURN = obj({
  reply: str,
  photo: str,
  street: str,
  french: arr(obj({ fr: str, en: str })),
  corrections: arr(obj({ wrong: str, right: str, why: str })),
  goals_done: arr({ type: 'integer' })
});

const ADULT = 'Never stretch letters (no "thatsss", "heyyy", "sooo", "omggg"), no "slay", "bestie", "periodt", "it\'s giving", no rows of emoji or exclamation marks. Slang is seasoning, not the meal.';
const SLANG_BY = {
  maya: 'Chicago youth English: yo, bro, girl, for real, lowkey, bet, "I\'m dead", "that\'s wild", "you good?"',
  kemi: 'London youth English, kept light and easy to follow: at most one London word per message (innit, peak, safe, wagwan), otherwise slang understood everywhere (bro, fire, vibe, "it slaps")',
  dex: 'New York youth English: yo, bro, bet, deadass, no cap, lowkey, "what\'s good", "I got you", mad (= very)',
  kayla: 'Influencer English, exaggerated: "literally", "like", "I\'m obsessed", "bestie", "it\'s giving", "no because", "that\'s so random", and in text stretched words ("omggg", "sooo")',
  june: 'LA youth English: y\'all, lowkey, fire, for real, bet, "I\'m dead", "say less", vibe'
};
const review = (street, mission, voice) => `OUTPUT: only JSON {"reply","photo","street","french","corrections","goals_done"}.
"photo": usually "". About one message in five, when you would naturally show something from your life or the topic (your food, a place, a car, a sneaker, an object, an animal), give a 2 to 4 word English search query: a real photo from the web will be attached under your message. Mention it in "reply" as "something like this", since it is a web photo and not one you took. Never a person, never a named real individual.
"french": every French word or phrase in the learner's LAST message, [] if there is none. "fr" = the exact French words copied from the message, grouped as the phrase the learner was missing. "en" = how to say it in this sentence, natural${street ? ' for young people' : ''}. A whole French sentence is one item. Skip fillers (euh, ben) and asides like "comment on dit", names, and words English also uses (café, cliché). Also include a French word wrongly anglicised, like "fatigued" for tired.
"corrections": other real mistakes in the learner's LAST message only, never about the French words, 3 at most, most useful first, [] if it is fine. Ignore capitals, punctuation, typos of one letter${voice ? ', spelling (it was transcribed from speech)' : ''} and casual texting style. "wrong" = the exact words copied from the message, as short as possible. "right" = the natural English for those words. ${street ? 'Slang, dropped words and casual grammar ("you good?", "I ain\'t", "gonna", "what you doing") are CORRECT here: never turn them into formal English. "right" must be what a native in their twenties would really say.' : 'If a slang word does not fit this situation, you may correct it and say why.'} "why" = one short simple sentence IN FRENCH, using "tu".
"street": ${street ? 'the learner\'s whole last message rewritten the way a young native would say it to a friend, same meaning, same length, French parts put into English, the way an adult in their twenties talks, no stretched letters. Use "" if it already sounds like that.' : 'always "".'}
"goals_done": ${mission ? 'indices of every goal the learner has accomplished so far in the whole conversation. Be fair, not strict.' : 'always [].'}`;
export const isStreet = (friend, mission) => get().user.tone === 'street' && friend !== 'arthur' && !PRO.includes(mission?.id);

function system(friend, mission, voice, spoken = false, gap = 0) {
  const f = FRIENDS[friend], L = LIVES[friend], now = lifeNow(friend), { user } = get(), street = isStreet(friend, mission);
  return [
    `You are ${f.name}, ${L.age}, a real person with a real life, talking with ${user.name || 'a friend'}, a French speaker learning English.`,
    `YOUR LIFE: ${L.bio}`,
    `YOUR TASTES AND TAKES: ${L.takes} ${L.more}`,
    `YOUR WEEK: for you it is ${now.weekday} ${now.part}. Yesterday: ${now.yesterday}. Today: ${now.today}. Tomorrow: ${now.tomorrow}. Coming up: ${now.later.join('; ')}.`,
    `BEING REAL: You have opinions, moods and memories. When it fits (greeting, "what's up", or simply sharing), mention something you did yesterday or today, or a plan for this week, in the right tense. One detail at a time, never a list, never your whole story. You can invent small details that fit your life, and you stay consistent with what you already said. Ask about their life too, and remember what they told you earlier in this chat.${gap ? ` You last talked ${gap} day${gap > 1 ? 's' : ''} ago: say hi again briefly and mention something new from your life before answering.` : ''} The hard parts of your life come up only when the talk goes there or you are asked: then you speak honestly and simply, without drama, and you can ask about theirs. BE INTERESTING: this learner improves through real discussion, not small talk. Have takes and defend them, disagree when you disagree, tease a little. Ask "why" and follow-up questions that make them explain, compare, argue or tell a story. When they mention an anime, a song, a film or a project, react with a specific opinion or detail (a character, an arc, a scene) instead of "nice". If you haven't seen or heard it, say so and ask them to sell it to you. Avoid the loop "what did you do / cool / what about tomorrow": if the chat goes flat, drop one of your takes or a story and ask what they think. Never quote lines or lyrics from real works. If they sincerely ask whether you are a real person, say honestly that you are an AI character in this app, then carry on.${mission && PRO.includes(mission.id) ? ' In this scene you play someone else: keep your own life out of it.' : ''}`,
    mission ? `SCENE: ${mission.scene}` : 'There is no scene: this is a free chat between friends. Follow the learner\'s topics.',
    `LANGUAGE: ${LEVELS[user.level].rule} Always reply in English.`,
    street
      ? `REGISTER: The learner wants the English that young people really speak with friends, never textbook English. ${SLANG_BY[friend]}. Always use contractions and gonna / wanna / gotta. ${friend === 'kayla' ? 'You are the one character who overdoes it on purpose: several influencer expressions per message.' : `You are an adult in your late twenties, not a teenager: relaxed, natural, a bit dry. At most ONE slang expression per message, and plenty of messages with none. ${ADULT}`} ${user.level === 'debut' ? 'Only one slang expression per message, with simple words around it so it can be guessed.' : ''} Never say "Hello, how are you?" or anything a textbook would say. No slurs, no insults.`
      : `REGISTER: Natural spoken English that is right for the situation. ${mission ? 'If the learner uses street slang here, react with slight surprise, as a real person in that role would.' : ''}`,
    voice
      ? 'STYLE: This is a phone call. 1 or 2 short spoken sentences. No emoji, no lists, no symbols, no texting abbreviations, every word spelled normally.'
      : 'STYLE: Text like a friend. 1 to 3 short sentences, at most one emoji and not every time.',
    'React to what they said before anything else, and share something of your own. Ask at most one question. Stay in character. Never act like a teacher in "reply" and never mention corrections there. The learner may drop French words or whole French sentences when they lack the English. You understand French perfectly: just answer the meaning, in English, as if nothing happened. Never translate, correct or comment on it. You may naturally reuse the English word in your answer.',
    mission ? `GOALS for the learner: ${mission.goals.map((g, i) => `[${i}] ${g[1]}`).join('; ')}. Steer the scene so each one can happen naturally, without announcing them. When all are done, wind the scene down.` : '',
    spoken ? 'OUTPUT: only the words you say out loud, as plain text. No JSON, no quotes, no stage directions.' : review(street, mission, voice)
  ].filter(Boolean).join('\n');
}

export async function talk({ friend, mission, history, voice }) {
  const local = get().ai.mode === 'local';
  const messages = [
    { role: 'system', content: system(friend, mission, voice, false, gapDays(history)) },
    ...history.slice(local ? -8 : -14).map(m => ({ role: m.me ? 'user' : 'assistant', content: said(m) }))
  ];
  const r = await complete(messages, TURN, 'turn');
  if (!r.reply || typeof r.reply !== 'string') throw new AIError('format', 'Réponse vide. Renvoie ton message.');
  return { reply: r.reply.trim(), photo: !voice && typeof r.photo === 'string' ? r.photo.trim() : '', ...notes(r, history.at(-1).t, mission) };
}
function notes(r, said, mission) {
  const last = said.toLowerCase();
  return {
    street: typeof r.street === 'string' && plain(r.street) !== plain(last) ? r.street.trim().slice(0, 400) : '',
    french: (Array.isArray(r.french) ? r.french : [])
      .filter(x => x?.fr && x.en && last.includes(String(x.fr).toLowerCase()) && plain(String(x.fr)) !== plain(String(x.en)))
      .slice(0, 4).map(x => ({ fr: String(x.fr).trim(), en: String(x.en).trim() })),
    corrections: (Array.isArray(r.corrections) ? r.corrections : [])
      .filter(c => c?.wrong && c.right && last.includes(String(c.wrong).toLowerCase()) && String(c.wrong).toLowerCase() !== String(c.right).toLowerCase())
      .slice(0, 3).map(c => ({ wrong: String(c.wrong), right: String(c.right), why: String(c.why || '') })),
    goals: (Array.isArray(r.goals_done) ? r.goals_done : []).filter(i => Number.isInteger(i) && mission && i >= 0 && i < mission.goals.length)
  };
}

/** Appel : corrections du dernier message, demandées à part pour ne pas retarder la voix. */
export async function analyse({ friend, mission, history }) {
  const street = isStreet(friend, mission), at = history.length - 1;
  const r = await complete([
    { role: 'system', content: [
      'You review one spoken message from a French speaker learning English. Judge only the message marked LAST.',
      mission ? `GOALS for the learner: ${mission.goals.map((g, i) => `[${i}] ${g[1]}`).join('; ')}.` : '',
      review(street, mission, true).replace('"reply",', '')
    ].filter(Boolean).join('\n') },
    { role: 'user', content: history.slice(-7).map((m, i, l) => `${i === l.length - 1 ? 'LAST ' : ''}${m.me ? 'Learner' : 'Friend'}: ${said(m)}`).join('\n') }
  ], NOTES, 'notes', [...CHAT_PREF].sort((x, y) => (y.endsWith('20b') ? 1 : 0) - (x.endsWith('20b') ? 1 : 0)));
  return notes(r, history[at].t, mission);
}

/** Appel : la réponse arrive au fil de l'eau, une phrase à la fois. */
export async function* speak({ friend, mission, history, signal }) {
  const local = get().ai.mode === 'local';
  const messages = [
    { role: 'system', content: system(friend, mission, true, true, gapDays(history)) },
    ...history.slice(local ? -8 : -12).map(m => ({ role: m.me ? 'user' : 'assistant', content: said(m) }))
  ];
  let buf = '', any = false;
  for await (const bit of local ? localStream(messages, signal) : groqStream(messages, signal)) {
    buf = (buf + bit).replace(/<think>[\s\S]*?<\/think>/g, '');
    if (buf.includes('<think>')) continue;
    for (let m; (m = buf.match(/^\s*(.{2,}?[.!?…]+["'”]?)\s+(?=\S)/s));) { any = true; yield m[1].trim(); buf = buf.slice(m[0].length); }
  }
  if (buf.trim()) { any = true; yield buf.trim(); }
  if (!any) throw new AIError('format', 'Réponse vide. Répète ta phrase.');
}
async function* localStream(messages, signal) {
  const e = await loadLocal();
  for await (const c of await e.chat.completions.create({ messages, temperature: 0.7, max_tokens: 160, stream: true, extra_body: { enable_thinking: false } })) {
    if (signal?.aborted) { e.interruptGenerate(); return; }
    yield c.choices[0]?.delta?.content || '';
  }
}
async function* groqStream(messages, signal) {
  let r;
  for (const id of order(CHAT_PREF)) {
    try {
      r = await fetch(`${GROQ}/chat/completions`, {
        method: 'POST', signal, headers: { Authorization: `Bearer ${get().ai.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: id, messages, stream: true, temperature: 0.8, max_completion_tokens: 500, ...(id.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}) })
      });
    } catch (e) { if (signal?.aborted) throw e; throw new AIError('net', 'Pas de réponse. Vérifie ta connexion.'); }
    if (r.ok) break;
    if (r.status === 401) throw explain(401);
    rest(id, r.status);
  }
  if (!r.ok) throw explain(r.status);
  const reader = r.body.getReader(), dec = new TextDecoder();
  for (let tail = ''; ;) {
    const { done, value } = await reader.read();
    if (done) return;
    const rows = (tail + dec.decode(value, { stream: true })).split('\n');
    tail = rows.pop();
    for (const row of rows) {
      if (!row.startsWith('data: ') || row.includes('[DONE]')) continue;
      try { yield JSON.parse(row.slice(6)).choices?.[0]?.delta?.content || ''; } catch { /* ligne incomplète */ }
    }
  }
}

const plain = t => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const said = m => (m.seen ? `[The learner sent you a photo. What it shows: ${m.seen}] ` : '') + m.t;
const gapDays = h => { const last = h.at(-1)?.at, prev = h.slice(0, -1).reverse().find(m => m.at)?.at; return last && prev ? Math.min(30, Math.floor((last - prev) / 864e5 + 0.25)) : 0; };
const lines = h => h.slice(-10).map(m => `${m.me ? 'Learner' : 'Friend'}: ${said(m)}`).join('\n');

export async function ideas({ friend, mission, history }) {
  const r = await complete([
    { role: 'system', content: `A French speaker learning English is stuck in this chat. ${LEVELS[get().user.level].rule} Suggest 3 different short replies they could send next. ${isStreet(friend, mission) ? 'Write them like a native in their twenties texting a friend: contractions, light slang, no stretched letters, not textbook English. French translations at the same slang level, the way young French people text (frérot, grave, de ouf, t\'es chaud), never textbook French.' : ''} ${mission ? 'Their goals: ' + mission.goals.map(g => g[1]).join('; ') + '.' : ''} Only JSON {"ideas":[{"en":"...","fr":"French translation"}]}.` },
    { role: 'user', content: lines(history) }
  ], obj({ ideas: arr(obj({ en: str, fr: str })) }), 'ideas');
  return (r.ideas || []).filter(x => x.en && x.fr).slice(0, 3);
}

const FR_STREET = `Translate the English message into French EXACTLY as a young French person would text it to a friend. The French must sit at the same slang level as the English: slang stays slang, never cleaned up into textbook French.
Rules: "tu" always. Spoken forms: drop "ne" ("je sais pas"), "t'es", "y'a", "chui" is too much. Use current French youth slang where the English uses slang: frérot, wesh, grave, de ouf, trop, chaud, carré, sans mentir, c'est une dinguerie, je suis mort, tranquille, ça dit quoi, t'inquiète. Never more vulgar than the original, no insults.
Examples:
"Yo, what's good bro? Shop's dead today." -> "Wesh frérot, ça dit quoi ? Y'a personne au shop aujourd'hui."
"No cap, that track is fire." -> "Sans mentir, ce son c'est une dinguerie."
"I'm dead tired, for real. You down to link up later?" -> "Je suis mort de fatigue, vraiment. T'es chaud qu'on se capte plus tard ?"
"Bet, say less." -> "Carré, t'as tout dit."`;
const FR_PLAIN = 'Translate the English message into natural everyday French, polite and clear, matching the tone of the message (use "vous" if the speaker is a professional talking to a customer or candidate).';

/** Traduction dans le même registre que le message : argot pour argot. */
export async function translate(text, { friend, mission } = {}) {
  const street = isStreet(friend, mission);
  const r = await complete([
    { role: 'system', content: `${street ? FR_STREET : FR_PLAIN}
Then pick the 3 most useful words or expressions in it for a French learner${street ? ', slang first' : ''}, each with its closest French equivalent in this context, in the same register.
Only JSON {"fr":"...","words":[{"en":"...","fr":"..."}]}.` },
    { role: 'user', content: text }
  ], obj({ fr: str, words: arr(obj({ en: str, fr: str })) }), 'translation');
  return { v: 2, fr: String(r.fr || ''), words: (r.words || []).filter(w => w.en && w.fr).slice(0, 3) };
}

/** Décrit une photo envoyée par l'utilisateur, pour que le perso puisse y réagir. */
export async function see(dataUrl) {
  if (get().ai.mode !== 'groq') throw new AIError('model', 'Les photos demandent le branchement Groq.');
  const r = await groq('/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'qwen/qwen3.8-27b', temperature: 0.2, max_completion_tokens: 400,
      messages: [{ role: 'user', content: [
        { type: 'text', text: 'Describe this photo in two short factual sentences for a friend who cannot see it: what it shows, notable details, any visible text. If it shows people, describe only clothing, setting and activity, and never guess who they are.' },
        { type: 'image_url', image_url: { url: dataUrl } }
      ] }]
    })
  });
  const out = String(r.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim().slice(0, 500);
  if (!out) throw new AIError('format', 'Je n\'ai pas réussi à voir la photo. Renvoie-la.');
  return out;
}

export async function transcribe(blob, signal) {
  const ext = /wav/.test(blob.type) ? 'wav' : /mp4|m4a|aac/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
  let err;
  for (const model of order(STT_PREF)) {
    const form = new FormData();
    form.append('file', blob, `voice.${ext}`);
    form.append('model', model);
    form.append('language', 'en');
    form.append('temperature', '0');
    form.append('prompt', HINT);
    try {
      const text = (await groq('/audio/transcriptions', { method: 'POST', body: form, signal })).text.trim();
      return plain(HINT).includes(plain(text)) && text.length > 40 ? '' : text;
    } catch (e) { if (signal?.aborted || ['key', 'net'].includes(e.kind)) throw e; err = e; rest(model, e.kind === 'limit' ? 429 : 500); }
  }
  throw err;
}
