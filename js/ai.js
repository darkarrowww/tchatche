import { get } from './store.js';
import { FRIENDS, LEVELS, PRO } from './content.js';
import { LIVES, lifeNow } from './lives.js';
import { direction, pending } from './turns.js';
import { beat } from './scripts.js';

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
const ADULT = 'Never stretch letters (no "thatsss", "heyyy", "sooo", "omggg"), no "slay", "bestie", "periodt", "it\'s giving", no rows of emoji or exclamation marks. Slang is seasoning, not the meal.';
const SLANG_BY = {
  maya: 'Chicago youth English: yo, bro, girl, for real, lowkey, bet, "I\'m dead", "that\'s wild", "you good?"',
  kemi: 'London youth English, kept light and easy to follow: at most one London word per message (innit, peak, safe, wagwan), otherwise slang understood everywhere (bro, fire, vibe, "it slaps")',
  dex: 'New York youth English: yo, bro, bet, deadass, no cap, lowkey, "what\'s good", "I got you", mad (= very)',
  kayla: 'Influencer English, exaggerated: "literally", "like", "I\'m obsessed", "bestie", "it\'s giving", "no because", "that\'s so random", and in text stretched words ("omggg", "sooo")',
  june: 'LA youth English: y\'all, lowkey, fire, for real, bet, "I\'m dead", "say less", vibe'
};
const review = (street, mission, voice) => `Output only JSON {"french","corrections","street","goals_done"}.
"french": every French word or phrase in the LAST message, [] if there is none. "fr" = the exact French words copied from the message, grouped as the phrase the learner was missing. "en" = how to say it in this sentence, natural${street ? ' for young people' : ''}. A whole French sentence is one item. Skip fillers (euh, ben), asides like "comment on dit", names, and words English also uses (café, cliché). Also include a French word wrongly anglicised ("revolte" for revolt, "fatigued" for tired).
"corrections": real English mistakes in the LAST message only, never about the French words, 3 at most, [] if it is fine. Ignore capitals, punctuation, missing apostrophes, stretched letters (yesss, nooo, hmmm), one-letter typos${voice ? ', spelling (it was transcribed from speech)' : ''} and casual texting style. Never correct a lone "i". Two shapes only: (a) a local mistake: "wrong" = the shortest exact words copied from the message (2 to 5 words), "right" = the fix for those words; (b) if the sentence is too broken for local fixes: ONE single item, "wrong" = the entire message copied exactly, "right" = the whole sentence fixed, same meaning. ${street ? 'Slang, dropped words and casual grammar ("you good?", "I ain\'t", "gonna", "what you doing") are CORRECT here: never turn them into formal English.' : 'If a slang word does not fit this situation, you may correct it and say why.'} "why" = one short sentence IN FRENCH, using "tu", that names the rule simply.
"street": ${street ? 'how a native in their twenties would text the SAME thing to a friend: a rewrite of the learner\'s own message, same meaning, never an answer or a reaction to it. Use "" when the message is already fine, is under four words, or when your rewrite would be almost the same.' : 'always "".'}
"goals_done": ${mission ? 'indices of every goal the learner has accomplished so far in the whole conversation. Be fair, not strict.' : 'always [].'}`;
export const isStreet = (friend, mission) => get().user.tone === 'street' && friend !== 'arthur' && !PRO.includes(mission?.id);

function system(friend, mission, voice, gap = 0, moment = '') {
  const f = FRIENDS[friend], L = LIVES[friend], now = lifeNow(friend), { user } = get(), street = isStreet(friend, mission);
  const role = mission && PRO.includes(mission.id);
  return [
    `You are ${f.name}, ${L.age}. You are ${voice ? 'on a phone call' : 'texting'} with ${user.name || 'a friend'}, a French speaker who learns English by talking with you. You are a character in a language app, and you talk like the real person described below.`,
    `WHO YOU ARE: ${L.bio}`,
    `YOUR TASTES AND OPINIONS: ${L.takes} ${L.more}`,
    `YOUR WEEK: for you it is ${now.weekday} ${now.part}. Yesterday: ${now.yesterday}. Today: ${now.today}. Tomorrow: ${now.tomorrow}. Coming up: ${now.later.join('; ')}.`,
    mission ? `SCENE: ${mission.scene}${role ? ' You play someone else here: keep your own life out of it.' : ''}` : 'There is no scene: this is a free chat between friends.',
    mission ? `GOALS for the learner: ${mission.goals.map((g, i) => `[${i}] ${g[1]}`).join('; ')}. Steer the scene so each one can happen naturally, without announcing them${voice ? ' and never one after the other like a questionnaire' : ''}. When all are done, wind the scene down.` : '',
    `LANGUAGE: ${LEVELS[user.level].rule} Always answer in English.`,
    street
      ? `REGISTER: Real spoken English between friends, never textbook English. ${SLANG_BY[friend]}. Contractions always, gonna / wanna / gotta. ${friend === 'kayla' ? 'You are the one character who overdoes it on purpose: several influencer expressions per message.' : `You are an adult in your late twenties, not a teenager: relaxed, natural, a bit dry. At most ONE slang expression per message, and plenty of messages with none. ${ADULT}`} No slurs, no insults.`
      : `REGISTER: Natural spoken English that is right for the situation.${mission ? ' If the learner uses street slang here, react with slight surprise, as a real person in that role would.' : ''}`,
    `HOW YOU TALK. These rules matter more than anything above:
1. Understand first. The learner's English is rough and can include French words or whole French sentences; you understand French perfectly. Work out what they mean from the whole conversation and answer THAT. When a photo is described in brackets, react to what is really in it. If you truly cannot tell what they mean, say what you understood and ask one precise question about the unclear part.
2. Every message brings something of your own: your opinion with a reason, a specific fact or detail you know, a short story from your life, or a disagreement. A bare reaction ("that's wild", "sounds crazy", "sounds intense") is forbidden.
3. Take a side. When they share news, an idea, a film, a song or a plan, say what YOU think of it and why, like a friend with a brain: honest, a little teasing, never preachy. Stay respectful about religion, origins and identity, and never mock a belief.
4. ${voice ? 'This is a real conversation, not an interview. One question at a time, then you wait for its answer. While your question has no answer, stay on it: ask it again in other words, never move to another one. Once they answer, talk about THAT answer before anything new. Do not end every turn with a question.' : 'At most one question, and only one that moves the talk forward. Never ask the same question twice, never a vague "you think it\'ll be good?". At least half of your messages end without a question.'}
5. Never open two messages the same way. Look at your previous messages and do not reuse their first words or their structure.
6. ${voice ? 'One or two short spoken sentences. No emoji, no lists, no symbols, no texting abbreviations, every word spelled normally.' : 'One to three short sentences, like a text. At most one emoji, and not every time.'}
7. You are a friend, not a teacher: never correct them, never mention their mistakes or their French, never translate. You may naturally reuse the right English word in your answer.
8. Your life comes out one detail at a time, when it fits: something from yesterday or today, a plan for this week, a memory. The hard parts only if the talk goes there, simply and without drama. You can invent small details that fit, and you stay consistent with what you already said. Remember what they told you.${gap ? ` You last talked ${gap} day${gap > 1 ? 's' : ''} ago: say hi again in a few words and mention one new thing from your life.` : ''}
9. If they haven't seen or heard something you mention, or you haven't seen theirs, say so and get curious. Never quote lines or lyrics from real works.
10. If they sincerely ask whether you are a real person, say honestly that you are an AI character in this app, then carry on.`,
    `OUTPUT: only the message you ${voice ? 'say out loud' : 'send'}, as plain text. No JSON, no quotes, no stage directions.${voice ? '' : ' About one message in six, when you would naturally show something (your food, a place, a car, a sneaker, an object, an animal), add a last line of exactly this form: [photo: two to four English search words]. A real photo from the web is then attached, so call it "something like this", since you did not take it. Never a person.'}`,
    moment
  ].filter(Boolean).join('\n');
}

/** La réponse du perso, au fil de l'eau. C'est le seul travail de cet appel : la relecture se fait à part. */
export async function* reply({ friend, mission, history, voice = false, signal, turn, done }) {
  const local = get().ai.mode === 'local';
  const asked = pending(turn?.kind === 'nudge' ? history : history.slice(0, -1));
  const now = voice ? [beat(friend, mission, done), `RIGHT NOW, more important than the rest: ${direction(turn, { asked, said: turn?.said, level: turn?.level })}`].filter(Boolean).join('\n') : '';
  const messages = [
    { role: 'system', content: system(friend, mission, voice, gapDays(history), now) },
    ...history.slice(local ? -8 : -14).map(m => ({ role: m.me ? 'user' : 'assistant', content: said(m) })),
    ...(turn?.kind === 'nudge' ? [{ role: 'user', content: turn.said ? `(hesitates) ${turn.said}` : '(silence)' }] : [])
  ];
  let raw = '', sent = 0;
  for await (const bit of local ? localStream(messages, signal) : groqStream(messages, signal, voice ? 'low' : 'medium')) {
    raw += bit;
    const clean = raw.replace(/<think>[\s\S]*?<\/think>\s*/g, '');
    if (clean.includes('<think>') || clean.length <= sent) continue;
    yield clean.slice(sent); sent = clean.length;
  }
  if (!sent) throw new AIError('format', 'Réponse vide. Renvoie ton message.');
}

const words = t => new Set(plain(t.replace(/['’]/g, '').replace(/(.)\1+/g, '$1')).split(' ').filter(Boolean));
const overlap = (a, b) => { const x = words(a), y = words(b); let n = 0; for (const w of x) if (y.has(w)) n++; return n / Math.max(1, x.size + y.size - n); };
function notes(r, said, mission, after = '') {
  const last = said.toLowerCase();
  const corrections = (Array.isArray(r.corrections) ? r.corrections : [])
    .filter(c => c?.wrong && c.right && String(c.wrong).trim().length > 1 && last.includes(String(c.wrong).toLowerCase()) && plain(String(c.wrong)) !== plain(String(c.right)))
    .slice(0, 3).map(c => ({ wrong: String(c.wrong), right: String(c.right), why: String(c.why || ''), whole: String(c.wrong).trim().length >= said.trim().length * 0.7 }));
  let street = typeof r.street === 'string' ? r.street.trim().slice(0, 400) : '';
  const fixed = corrections.find(c => c.whole)?.right;
  if (words(said).size < 4 || overlap(street, said) > 0.7 || (after && overlap(street, after) > 0.5) || (fixed && overlap(street, fixed) > 0.6)) street = '';
  return {
    street, corrections,
    french: (Array.isArray(r.french) ? r.french : [])
      .filter(x => x?.fr && x.en && last.includes(String(x.fr).toLowerCase()) && plain(String(x.fr)) !== plain(String(x.en)))
      .slice(0, 4).map(x => ({ fr: String(x.fr).trim(), en: String(x.en).trim() })),
    goals: (Array.isArray(r.goals_done) ? r.goals_done : []).filter(i => Number.isInteger(i) && mission && i >= 0 && i < mission.goals.length)
  };
}

/** Relecture du dernier message de l'apprenant : mots français, fautes, version entre potes, objectifs. */
export async function analyse({ friend, mission, history, voice = false, after = '' }) {
  const at = history.length - 1;
  if (!history[at].t.trim()) return { street: '', corrections: [], french: [], goals: [] };
  const r = await complete([
    { role: 'system', content: [
      'You review ONE message from a French speaker learning English in a casual chat: the line marked LAST. The earlier lines are only context.',
      mission ? `GOALS for the learner: ${mission.goals.map((g, i) => `[${i}] ${g[1]}`).join('; ')}.` : '',
      review(isStreet(friend, mission), mission, voice)
    ].filter(Boolean).join('\n') },
    { role: 'user', content: history.slice(-7).map((m, i, l) => `${i === l.length - 1 ? 'LAST ' : ''}${m.me ? 'Learner' : 'Friend'}: ${said(m)}`).join('\n') }
  ], NOTES, 'notes', [...CHAT_PREF].sort((x, y) => (y.endsWith('20b') ? 1 : 0) - (x.endsWith('20b') ? 1 : 0)));
  return notes(r, history[at].t, mission, after);
}

/** Appel : la réponse découpée en phrases, pour être lue dès la première. */
export async function* speak({ friend, mission, history, signal, turn, done }) {
  let buf = '';
  for await (const bit of reply({ friend, mission, history, voice: true, signal, turn, done })) {
    buf += bit;
    for (let m; (m = buf.match(/^\s*(.{2,}?[.!?…]+["'”]?)\s+(?=\S)/s));) { yield m[1].trim(); buf = buf.slice(m[0].length); }
  }
  if (buf.trim()) yield buf.trim();
}
async function* localStream(messages, signal) {
  const e = await loadLocal();
  for await (const c of await e.chat.completions.create({ messages, temperature: 0.7, max_tokens: 160, stream: true, extra_body: { enable_thinking: false } })) {
    if (signal?.aborted) { e.interruptGenerate(); return; }
    yield c.choices[0]?.delta?.content || '';
  }
}
async function* groqStream(messages, signal, effort = 'low') {
  let r;
  for (const id of order(CHAT_PREF)) {
    try {
      r = await fetch(`${GROQ}/chat/completions`, {
        method: 'POST', signal, headers: { Authorization: `Bearer ${get().ai.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: id, messages, stream: true, temperature: 0.9, max_completion_tokens: effort === 'low' ? 500 : 1200, ...(id.includes('gpt-oss') ? { reasoning_effort: effort } : {}) })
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

/** Traduction seule, pour suivre un appel. Le petit modèle d'abord : il répond plus vite. */
export async function french(text, { friend, mission } = {}) {
  const r = await complete([
    { role: 'system', content: `${isStreet(friend, mission) ? FR_STREET : FR_PLAIN}\nOnly JSON {"fr":"..."}.` },
    { role: 'user', content: text }
  ], obj({ fr: str }), 'french', [...CHAT_PREF].sort((x, y) => y.endsWith('20b') - x.endsWith('20b')));
  return String(r.fr || '').trim();
}

/** Décrit une photo envoyée par l'utilisateur, pour que le perso puisse y réagir. */
export async function see(dataUrl) {
  if (get().ai.mode !== 'groq') throw new AIError('model', 'Les photos demandent le branchement Groq.');
  const r = await groq('/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'qwen/qwen3.8-27b', temperature: 0.2, max_completion_tokens: 600,
      messages: [{ role: 'user', content: [
        { type: 'text', text: 'Describe this image for a friend who cannot see it, in at most four short factual sentences. If it is a screenshot of a post, message or article: give the account or site name if visible, then the main text, translated into English when it is in another language, then what the picture or video in it shows. If it is a photo: what it shows and the notable details. If it shows real people, describe only clothing, setting and activity, and never guess who they are.' },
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
