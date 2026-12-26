import * as S from './store.js';
import * as AI from './ai.js';
import * as V from './voice.js';
import { FRIENDS, CHAPTERS, MISSIONS, LEVELS, getMission } from './content.js';
import { clipFor } from './clips.js';
import { SLANG, slangOfDay } from './slang.js';
import { $, $$, esc, icon, avatar, toast, goalsList, fixes } from './ui.js';

const app = $('#app');
const go = h => { location.hash = h; };
let leave = null;

const ctxOf = id => {
  const mission = getMission(id) || null;
  const friend = mission ? mission.friend : id;
  return FRIENDS[friend] ? { id, mission, friend, f: FRIENDS[friend] } : null;
};
const begin = c => {
  const ch = S.chat(c.id);
  if (!ch.msgs.length) { ch.msgs.push({ t: c.mission ? c.mission.opener : c.f.opener }); S.save(); }
  return ch;
};

/* Un tour de conversation, partagé par le chat et l'appel */
async function turn(c, voice) {
  const ch = S.chat(c.id), me = ch.msgs.at(-1);
  const r = await AI.talk({ friend: c.friend, mission: c.mission, history: ch.msgs, voice });
  me.fix = r.corrections; me.alt = r.street;
  ch.msgs.push({ t: r.reply });
  if (ch.msgs.length > 200) ch.msgs.splice(0, ch.msgs.length - 200);
  if (!voice) S.today().msgs++;
  let won = false;
  if (c.mission) {
    ch.goals = [...new Set([...ch.goals, ...r.goals])];
    if (ch.goals.length === c.mission.goals.length && !ch.won) {
      ch.won = won = true;
      S.get().done[c.id] = S.dayKey();
      c.mission.phrases.forEach(([en, fr]) => S.addWord(en, fr));
    }
  }
  if (!S.save()) toast('Mémoire du navigateur pleine : la suite ne sera pas gardée.');
  return { ...r, won };
}

/* Thème */
const night = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => { const t = S.get().theme; return t === 'dark' || (t !== 'light' && night.matches); };
function paintTheme() {
  const d = isDark();
  document.documentElement.dataset.theme = d ? 'dark' : 'light';
  $('meta[name=theme-color]').content = d ? '#0B0A0A' : '#F6F5F5';
  const b = $('#theme');
  if (b) { b.innerHTML = icon(d ? 'light' : 'dark'); b.setAttribute('aria-label', d ? 'Passer en mode clair' : 'Passer en mode sombre'); }
}
night.addEventListener('change', paintTheme);
document.addEventListener('click', e => {
  if (!e.target.closest('#theme')) return;
  S.get().theme = isDark() ? 'light' : 'dark'; S.save(); paintTheme();
});

/* Pages */
const tabs = cur => `<nav class="tabs" aria-label="Menu">${[['today', 'sun', 'Aujourd\'hui'], ['friends', 'talk', 'Parler'], ['program', 'path', 'Programme'], ['notebook', 'book', 'Carnet']]
  .map(([h, i, t]) => `<a href="#${h}" ${cur === h ? 'aria-current="page"' : ''}>${icon(i)}${t}</a>`).join('')}</nav>`;
const page = (cur, html) => { app.innerHTML = `<main class="page">${html}</main>${cur ? tabs(cur) : ''}`; };
const head = (title, back) => `<header class="top">${back ? `<a class="icon" href="#${back}" aria-label="Retour">${icon('back')}</a>` : ''}<h1>${title}</h1>${back ? '' : `<button class="icon" id="theme" aria-label="${isDark() ? 'Passer en mode clair' : 'Passer en mode sombre'}">${icon(isDark() ? 'light' : 'dark')}</button><a class="icon" href="#settings" aria-label="Réglages">${icon('gear')}</a>`}</header>`;
const speakBtn = (text, who = 'june') => `<button class="icon" data-say="${esc(text)}" data-who="${who}" aria-label="Écouter : ${esc(text)}">${icon('ear')}</button>`;

const views = {
  today() {
    const s = S.get(), m = S.nextMission(), f = FRIENDS[m.friend], st = S.steps(), d = S.today(), n = S.streak(), due = S.dueWords().length;
    const all = Object.values(st).every(Boolean);
    const step = (ok, i, href, b, p) => `<li class="${ok ? 'ok' : ''}"><a href="#${href}"><span class="num">${ok ? icon('check') : i}</span><span><b>${b}</b><span class="soft">${p}</span></span>${icon('next')}</a></li>`;
    const nextHref = !st.review && due ? 'review' : !st.chat ? `mission/${m.id}` : !st.call ? `call/${m.id}` : `mission/${m.id}`;
    page('today', `${head(s.user.name ? `Salut ${esc(s.user.name)}` : 'Salut')}
      ${n ? `<p class="streak"><span class="hl">${n} jour${n > 1 ? 's' : ''} d'affilée</span></p>` : ''}
      ${AI.ready() ? '' : `<section class="today"><h2>Il manque juste l'IA</h2><p class="soft">Branche une IA open source gratuite pour pouvoir discuter. Ça prend deux minutes.</p><a class="btn wide" href="#connect">Brancher l'IA</a></section>`}
      <section class="today"><h2>${all ? 'Séance terminée' : 'Ta séance du jour'}</h2>
        <p class="soft">${all ? 'Reviens demain, ou continue pour le plaisir.' : `Environ 10 minutes, avec ${f.name}.`}</p>
        <ol class="steps">
          ${step(st.review, 1, 'review', 'Réviser', due ? `${due} expression${due > 1 ? 's' : ''} à revoir` : 'Rien à revoir pour l\'instant')}
          ${step(st.chat, 2, `mission/${m.id}`, `Écrire : ${esc(m.title.toLowerCase())}`, `${Math.min(d.msgs, S.GOAL_MSGS)} message${d.msgs > 1 ? 's' : ''} sur ${S.GOAL_MSGS}`)}
          ${step(st.call, 3, `call/${m.id}`, `Appeler ${f.name}`, `${Math.min(2, Math.floor(d.call / 60))} min sur 2`)}
        </ol>
        <a class="btn wide" href="#${nextHref}">${all ? 'Continuer à parler' : d.msgs || d.call || d.review ? 'Continuer' : 'Commencer'}</a></section>
      ${s.user.tone === 'street' ? (([en, fr, ex, where]) => `<section><h2>L'expression du jour</h2><div class="row"><div class="g"><h3 lang="en"><span class="hl">${esc(en)}</span></h3><p>${esc(fr)}</p><p lang="en">${esc(ex)}</p></div>${speakBtn(ex, where === 'UK' ? 'kemi' : 'dex')}</div><a class="link" href="#slang" style="display:inline-block">Voir tout l'argot</a></section>`)(slangOfDay()) : ''}
      <section><h2>Discuter librement</h2><div class="friends" style="margin-top:14px">${Object.entries(FRIENDS).map(([id, x]) => `<a href="#chat/${id}">${avatar(id)}${x.name}</a>`).join('')}</div></section>`);
  },

  friends() {
    page('friends', `${head('Parler')}<p class="soft">Pas de sujet imposé. Choisis quelqu'un, écris ou appelle.</p>
      <ul class="rows">${Object.entries(FRIENDS).map(([id, f]) => `<li class="row">${avatar(id)}<div class="g"><h3>${f.name}</h3><p>${f.city}, ${esc(f.job)}</p></div>
        <div class="pair"><a class="icon" href="#chat/${id}" aria-label="Écrire à ${f.name}">${icon('talk')}</a><a class="icon" href="#call/${id}" aria-label="Appeler ${f.name}">${icon('phone')}</a></div></li>`).join('')}</ul>`);
  },

  program() {
    const done = S.get().done, n = MISSIONS.filter(m => done[m.id]).length, nx = S.nextMission();
    page('program', `${head('Programme')}<div><p class="soft">${n} mission${n > 1 ? 's' : ''} réussie${n > 1 ? 's' : ''} sur ${MISSIONS.length}. Fais-les dans l'ordre ou pioche.</p><div class="meter" style="margin-top:10px"><i style="transform:scaleX(${n / MISSIONS.length})"></i></div></div>
      ${CHAPTERS.map(c => `<section><h2>${esc(c.title)}</h2><ul class="rows">${c.missions.map(m => `<li><a class="row" href="#mission/${m.id}">${avatar(m.friend)}<div class="g"><h3>${m.id === nx.id && !done[m.id] ? `<span class="hl">${esc(m.title)}</span>` : esc(m.title)}</h3><p>${esc(m.why)}</p></div>${done[m.id] ? `<span class="tick" role="img" aria-label="Réussie">${icon('check')}</span>` : icon('next')}</a></li>`).join('')}</ul></section>`).join('')}`);
  },

  mission(id) {
    const c = ctxOf(id); if (!c?.mission) return go('program');
    const m = c.mission, ch = S.get().chats[id], on = ch?.msgs.length > 1;
    page('', `${head(esc(m.title), 'program')}
      <div class="scene">${avatar(m.friend)}<div><h2>Avec ${c.f.name}</h2><p class="soft">${esc(m.why)}</p></div></div>
      <section><h2>À réussir</h2>${goalsList(m.goals, ch?.goals || [])}</section>
      <section><h2>Pour t'aider</h2><ul class="phr">${m.phrases.map(([en, fr]) => `<li><div><b lang="en">${esc(en)}</b><span>${esc(fr)}</span></div>${speakBtn(en, m.friend)}</li>`).join('')}</ul></section>
      <div class="actions two"><a class="btn" href="#chat/${id}">${icon('talk')}${on ? 'Reprendre par message' : 'Par message'}</a><a class="btn alt" href="#call/${id}">${icon('phone')}Au téléphone</a></div>
      ${on ? `<div class="actions two"><a class="link" href="#recap/${id}">Voir mes corrections</a><button class="link" id="again">Recommencer à zéro</button></div>` : ''}`);
    $('#again')?.addEventListener('click', () => { delete S.get().chats[id]; S.save(); views.mission(id); toast('Mission remise à zéro'); });
  },

  recap(id) {
    const c = ctxOf(id); if (!c) return go('today');
    const mine = (S.get().chats[id]?.msgs || []).filter(m => m.me), bad = mine.filter(m => m.fix?.length);
    const nx = S.nextMission();
    page('', `${head('Ton bilan', c.mission ? `mission/${id}` : 'friends')}
      <p>${mine.length} message${mine.length > 1 ? 's' : ''} en anglais avec ${c.f.name}, dont ${mine.length - bad.length} sans rien à corriger.</p>
      ${c.mission ? `<section><h2>${esc(c.mission.title)}</h2>${goalsList(c.mission.goals, S.chat(id).goals)}</section>` : ''}
      <section><h2>À retenir</h2>${bad.length ? `<ul class="phr">${bad.flatMap(m => m.fix).slice(-20).reverse().map(x => `<li><div><b lang="en"><s class="soft" style="font-weight:400">${esc(x.wrong)}</s> <span class="hl" style="font-size:1em">${esc(x.right)}</span></b><span>${esc(x.why)}</span></div>${speakBtn(x.right, c.friend)}</li>`).join('')}</ul>` : '<p class="soft">Aucune correction pour l\'instant.</p>'}</section>
      <div class="actions two"><a class="btn" href="#mission/${nx.id}">Mission suivante</a><a class="btn alt" href="#today">Retour à l'accueil</a></div>`);
  },

  slang() {
    const has = en => S.get().words.some(w => w.en.toLowerCase() === en.toLowerCase());
    page('', `${head('Argot', 'today')}<p class="soft">Comment les jeunes parlent vraiment, avec l'équivalent chez nous. UK, c'est surtout Londres. Entre potes seulement : pas avec un client ou un recruteur.</p>
      ${SLANG.map(c => `<section><h2>${esc(c.title)}</h2><ul class="phr">${c.items.map(([en, fr, ex, where]) => `<li><div><b lang="en">${esc(en)}</b><span>${esc(fr)}</span><br><span lang="en">${esc(ex)}</span>${where === 'partout' ? '' : ` <span>(${esc(where)})</span>`}</div>${speakBtn(ex, where === 'UK' ? 'kemi' : 'dex')}<button class="icon" data-w="${esc(en)}" data-f="${esc(fr)}" aria-label="${has(en) ? 'Déjà dans ton carnet' : `Ajouter ${esc(en)} au carnet`}" ${has(en) ? 'disabled' : ''}>${icon(has(en) ? 'check' : 'plus')}</button></li>`).join('')}</ul></section>`).join('')}`);
    $$('[data-w]').forEach(b => b.onclick = () => { S.addWord(b.dataset.w, b.dataset.f); b.disabled = true; b.innerHTML = icon('check'); toast('Dans ton carnet'); });
  },

  notebook() {
    const w = S.get().words, due = S.dueWords().length;
    page('notebook', `${head('Carnet')}
      ${w.length ? `<div class="actions"><a class="btn wide" href="#review">${due ? `Réviser ${due} expression${due > 1 ? 's' : ''}` : 'Réviser quand même'}</a></div>` : '<p class="soft">Ton carnet est vide. Réussis une mission, traduis un message, ou ajoute une expression ici.</p>'}
      <form id="add" class="actions two"><label class="field"><span>Anglais</span><input type="text" name="en" lang="en" autocomplete="off" required></label><label class="field" style="margin:0"><span>Français</span><input type="text" name="fr" autocomplete="off" required></label><button class="btn alt">${icon('plus')}Ajouter</button></form>
      <ul class="phr">${w.map(x => `<li><div><b lang="en">${esc(x.en)}</b><span>${esc(x.fr)}</span></div><span class="level" role="img" aria-label="Niveau ${x.box} sur 5">${[1, 2, 3, 4, 5].map(i => `<i class="${x.box >= i ? 'ok' : ''}"></i>`).join('')}</span>${speakBtn(x.en)}<button class="icon" data-del="${esc(x.en)}" aria-label="Supprimer ${esc(x.en)}">${icon('bin')}</button></li>`).join('')}</ul>`);
    $('#add').onsubmit = e => {
      e.preventDefault(); const d = new FormData(e.target);
      toast(S.addWord(d.get('en'), d.get('fr')) ? 'Ajouté au carnet' : 'Déjà dans ton carnet'); views.notebook();
    };
    $$('[data-del]').forEach(b => b.onclick = () => { S.removeWord(b.dataset.del); views.notebook(); toast('Supprimé du carnet'); });
  },

  review() {
    let list = S.dueWords().slice(0, 10);
    if (!list.length) list = [...S.get().words].sort((a, b) => a.box - b.box).slice(0, 10);
    if (!list.length) {
      S.nextMission().phrases.forEach(([en, fr]) => S.addWord(en, fr));
      list = S.dueWords().slice(0, 10);
    }
    const total = list.length; let good = 0;
    const seen = new Set();
    const show = () => {
      if (!list.length) {
        S.today().review = true; S.save();
        page('', `${head('Révision terminée', 'today')}<div class="card"><p class="q">${good} sur ${total} du premier coup</p><p class="soft">Celles que tu connais reviendront plus tard, les autres plus vite.</p></div><div class="actions"><a class="btn wide" href="#mission/${S.nextMission().id}">Passer à la mission</a><a class="btn alt wide" href="#today">Retour à l'accueil</a></div>`);
        return;
      }
      const w = list[0];
      page('', `${head('Révision', 'today')}<div class="meter" role="img" aria-label="${total - list.length} sur ${total}"><i style="transform:scaleX(${(total - list.length) / total})"></i></div>
        <div class="card"><p class="soft">Comment tu dis ça en anglais ?</p><p class="q">${esc(w.fr)}</p><div id="ans"></div></div><div class="actions" id="act"><button class="btn wide" id="show">Voir la réponse</button></div>`);
      $('#show').onclick = () => {
        $('#ans').innerHTML = `<p class="q" lang="en"><span class="hl">${esc(w.en)}</span></p>`;
        $('#act').className = 'actions two';
        $('#act').innerHTML = '<button class="btn" id="y">Je savais</button><button class="btn alt" id="n">À revoir</button>';
        listen(w.en, 'june');
        const next = ok => {
          if (!seen.has(w)) { S.grade(w, ok); if (ok) good++; seen.add(w); }
          list.shift(); if (!ok) list.push(w);
          V.hush(); show();
        };
        $('#y').onclick = () => next(true); $('#n').onclick = () => next(false);
        $('#y').focus({ preventScroll: true });
      };
    };
    show();
  },

  chat(id) {
    const c = ctxOf(id); if (!c) return go('friends');
    const ch = begin(c), m = c.mission;
    let busy = false, rec = null, alive = true, recording = false;
    app.innerHTML = `<div class="chat"><header class="bar"><a class="icon" href="#${m ? `mission/${id}` : 'friends'}" aria-label="Retour">${icon('back')}</a>${avatar(c.friend)}<div class="g"><h2 style="font-size:1.1rem">${c.f.name}</h2><p>${m ? esc(m.title) : c.f.city}</p></div><a class="icon" href="#recap/${id}" aria-label="Mes corrections">${icon('text')}</a><a class="icon" href="#call/${id}" aria-label="Appeler ${c.f.name}">${icon('phone')}</a></header>
      ${m ? '<details class="goalbar"><summary></summary><div id="gl"></div></details>' : ''}
      <div class="log" id="log" role="log" aria-live="polite" tabindex="0" aria-label="Conversation"></div><div class="ideas" id="ideas" hidden></div>
      <form class="compose" id="f"><button type="button" class="icon" id="help" aria-label="Je suis bloqué, donne-moi des idées">${icon('help')}</button><textarea id="t" rows="1" lang="en" placeholder="Écris en anglais" aria-label="Ton message" autocapitalize="sentences"></textarea><button type="button" class="icon" id="mic" aria-label="Dicter un message">${icon('mic')}</button><button class="icon send" aria-label="Envoyer">${icon('send')}</button></form></div>`;
    const log = $('#log'), ta = $('#t'), mic = $('#mic');
    const goals = () => {
      if (!m) return;
      $('.goalbar summary').innerHTML = `<span class="dots">${m.goals.map((_, i) => `<i class="${ch.goals.includes(i) ? 'ok' : ''}"></i>`).join('')}</span><span>${ch.goals.length === m.goals.length ? 'Mission réussie' : `${ch.goals.length} objectif${ch.goals.length > 1 ? 's' : ''} sur ${m.goals.length}`}</span>`;
      $('#gl').innerHTML = goalsList(m.goals, ch.goals);
    };
    const marked = x => {
      let h = esc(x.t);
      for (const k of x.fix || []) {
        const w = esc(k.wrong), i = h.toLowerCase().indexOf(w.toLowerCase());
        if (i >= 0 && !/<[^>]*$/.test(h.slice(0, i))) h = `${h.slice(0, i)}<mark class="hl">${h.slice(i, i + w.length)}</mark>${h.slice(i + w.length)}`;
      }
      return h;
    };
    const bubble = (x, i) => x.me
      ? `<div class="msg me"><div class="bub" lang="en">${marked(x)}</div>${x.fix ? (x.fix.length ? fixes(x.fix) : '<p class="fine">Rien à corriger</p>') : ''}${x.alt ? `<div class="alt"><span>Entre potes</span><b lang="en">${esc(x.alt)}</b><button class="icon" data-say="${esc(x.alt)}" data-who="${c.friend}" aria-label="Écouter la version entre potes">${icon('ear')}</button></div>` : ''}</div>`
      : `<div class="msg"><div class="bub" lang="en">${esc(x.t)}</div><div class="tools"><button data-say="${esc(x.t)}" data-who="${c.friend}">${icon('ear')}Écouter</button><button data-tr="${i}">${icon('lang')}Traduire</button></div></div>`;
    const draw = extra => {
      log.innerHTML = ch.msgs.map(bubble).join('') + (extra || '')
        + (ch.won ? `<div class="end"><h3>Mission réussie</h3><p class="soft">Les 4 expressions clés sont dans ton carnet. Tu peux continuer à discuter ou passer à la suite.</p><a class="btn" href="#recap/${id}">Voir mon bilan</a></div>` : '');
      const last = $$('.msg', log).at(-1);
      log.scrollTop = ch.won && !extra ? Math.max(0, last.offsetTop - 160) : log.scrollHeight;
      goals();
    };
    const ask = async () => {
      if (busy) return;
      busy = true; $('#ideas').hidden = true;
      draw('<div class="msg"><div class="bub wait" role="img" aria-label="Écrit"><i></i><i></i><i></i></div></div>');
      try {
        const r = await turn(c, false);
        if (!alive) return;
        draw(); if (r.won) toast('Mission réussie');
      } catch (e) {
        if (!alive) return;
        draw(`<div class="err" role="alert"><p>${esc(e.message)}</p><button class="link" id="retry">Réessayer</button>${['key', 'model', 'gpu'].includes(e.kind) ? '<br><a class="link" href="#connect">Ouvrir le branchement</a>' : ''}</div>`);
        $('#retry').onclick = ask;
      } finally { busy = false; }
    };
    const send = text => {
      text = text.trim(); if (!text || busy) return;
      if (!AI.ready()) return go('connect');
      if (ch.msgs.at(-1).me) ch.msgs.at(-1).t += '\n' + text; else ch.msgs.push({ me: true, t: text });
      S.save(); ta.value = ''; size(); ask();
    };
    const size = () => { ta.style.height = 'auto'; ta.style.height = Math.min(130, ta.scrollHeight + 2) + 'px'; };
    ta.oninput = size;
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(ta.value); } };
    $('#f').onsubmit = e => { e.preventDefault(); send(ta.value); };
    mic.onclick = async () => {
      if (!AI.ready()) return go('connect');
      if (recording) return rec.stop?.();
      if (mic.disabled) return;
      V.unlock(); V.hush(); mic.disabled = true;
      try {
        rec = new V.Recorder(); await rec.open();
        if (!alive) return rec.close();
        recording = true; mic.disabled = false; mic.classList.add('rec'); mic.innerHTML = icon('stop'); mic.setAttribute('aria-label', 'Arrêter et transcrire'); ta.placeholder = 'Parle en anglais';
        const blob = await rec.record();
        rec.close(); recording = false; mic.disabled = true; mic.classList.remove('rec'); mic.innerHTML = icon('mic'); ta.placeholder = 'Je transcris';
        const text = blob && alive ? await V.hear(blob) : '';
        if (!alive) return;
        if (text) { ta.value = (ta.value + ' ' + text).trim(); size(); ta.focus(); } else toast('Je n\'ai rien entendu. Réessaie plus près du micro.');
      } catch (e) { rec?.close(); toast(e.message); }
      finally { recording = false; mic.disabled = false; mic.classList.remove('rec'); mic.innerHTML = icon('mic'); mic.setAttribute('aria-label', 'Dicter un message'); ta.placeholder = 'Écris en anglais'; }
    };
    $('#help').onclick = async e => {
      const box = $('#ideas'), b = e.currentTarget;
      if (!box.hidden) { box.hidden = true; return; }
      if (!AI.ready()) return go('connect');
      if (busy || b.disabled) return;
      b.disabled = true; box.hidden = false; box.innerHTML = '<p class="soft small">Je cherche des idées</p>';
      try {
        const list = await AI.ideas({ friend: c.friend, mission: m, history: ch.msgs });
        box.innerHTML = list.map(x => `<button type="button" data-idea="${esc(x.en)}"><b lang="en">${esc(x.en)}</b><span>${esc(x.fr)}</span></button>`).join('') || '<p class="soft small">Pas d\'idée cette fois. Réessaie.</p>';
        $$('[data-idea]', box).forEach(x => x.onclick = () => { ta.value = x.dataset.idea; size(); box.hidden = true; ta.focus(); });
      } catch (err) { box.hidden = true; toast(err.message); } finally { b.disabled = false; }
    };
    log.onclick = async e => {
      const w = e.target.closest('[data-w]');
      if (w) { S.addWord(w.dataset.w, w.dataset.f); w.disabled = true; return toast('Dans ton carnet'); }
      const b = e.target.closest('[data-tr]'); if (!b) return;
      if (!AI.ready()) return go('connect');
      const box = b.closest('.msg'), old = $('.trad', box);
      if (old) return old.remove();
      const x = ch.msgs[b.dataset.tr], out = document.createElement('div');
      out.className = 'trad'; out.textContent = 'Je traduis'; box.append(out);
      try {
        x.tr ??= await AI.translate(x.t); S.save();
        out.innerHTML = `<p>${esc(x.tr.fr)}</p>${x.tr.words.map(k => `<button data-w="${esc(k.en)}" data-f="${esc(k.fr)}" aria-label="Ajouter ${esc(k.en)} au carnet"><span lang="en">${esc(k.en)}</span>&nbsp;: ${esc(k.fr)}</button>`).join('')}`;
      } catch (err) { out.remove(); toast(err.message); }
    };
    draw();
    if (ch.msgs.at(-1).me && AI.ready()) ask();
    leave = () => { alive = false; rec?.close(); V.hush(); };
  },

  call(id) {
    const c = ctxOf(id); if (!c) return go('friends');
    if (!AI.ready()) return go('connect');
    const ch = begin(c), m = c.mission, set = S.get().voice;
    let alive = true, started = false, paused = false, rec = null, t0 = 0, phase = 'idle', counted = 0;
    app.innerHTML = `<main class="call" data-s="idle"><div class="who"><h1>${c.f.name}</h1><p id="time">${m ? esc(m.title) : c.f.city}</p></div><div id="cg">${m ? goalsList(m.goals, ch.goals) : ''}</div>
      <div class="face"><div class="halo"></div>${avatar(c.friend)}</div><p class="state" id="st" role="status">Prêt ?</p><div class="subs" id="subs"></div>
      <div class="keys"><button class="key" id="sub" aria-label="Sous-titres" aria-pressed="${set.subtitles}">${icon('text')}</button><button class="key talk" id="go" aria-label="Démarrer l'appel">${icon('phone')}</button><button class="key hang" id="hang" aria-label="Raccrocher">${icon('hang')}</button></div></main>`;
    const root = $('.call'), st = $('#st'), subs = $('#subs'), btn = $('#go');
    const mode = (s, text) => {
      phase = s; root.dataset.s = s; st.textContent = text; root.style.setProperty('--lv', 0);
      const L = { listen: ['send', 'J\'ai fini de parler'], speak: ['mic', `Couper ${c.f.name} et parler`], idle: ['mic', 'Parler'], think: ['mic', 'Patiente'] }[s];
      btn.innerHTML = icon(L[0]); btn.setAttribute('aria-label', L[1]); btn.disabled = s === 'think';
    };
    const them = () => { const x = [...ch.msgs].reverse().find(q => !q.me); return x ? x.t : ''; };
    const paint = () => {
      const me = [...ch.msgs].reverse().find(q => q.me);
      subs.innerHTML = started ? `${set.subtitles ? `${me ? `<p class="you" lang="en">${esc(me.t)}</p>` : ''}` : ''}${me?.fix?.length ? fixes(me.fix.slice(0, 1)) : ''}${me?.alt ? `<p class="small"><span class="soft">Entre potes :</span> <b lang="en">${esc(me.alt)}</b></p>` : ''}${set.subtitles ? `<p class="them" lang="en">${esc(them())}</p>` : ''}` : '<p class="soft">Mets tes écouteurs si tu peux. Parle normalement, avec des fautes, c\'est le but.</p>';
      if (m) $('#cg').innerHTML = goalsList(m.goals, ch.goals);
    };
    const pause = text => { paused = true; mode('idle', text); };
    const clock = () => {
      if (!t0) return;
      const s = Math.floor((Date.now() - t0) / 1000);
      if (alive) $('#time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (s - counted >= 5) { S.today().call += s - counted; counted = s; S.save(); }
    };
    let ticker;
    const speak = async () => {
      mode('speak', `${c.f.name} parle`); paint();
      try { await V.say(them(), c.friend); }
      catch (e) { toast(e.message); }
    };
    const loop = async first => {
      paused = false;
      if (first) await speak();
      let silent = 0;
      while (alive && !paused) {
        mode('listen', set.handsFree ? 'Je t\'écoute' : 'Je t\'écoute, appuie quand tu as fini');
        try {
          const blob = await rec.record({ auto: set.handsFree, onLevel: l => root.style.setProperty('--lv', l) });
          if (!alive) return;
          mode('think', 'Une seconde');
          const text = blob ? await V.hear(blob) : '';
          if (!alive) return;
          if (!text) { if (++silent >= 2) return pause('Je n\'entends rien. Appuie pour parler.'); continue; }
          silent = 0;
          if (ch.msgs.at(-1).me) ch.msgs.at(-1).t += ' ' + text; else ch.msgs.push({ me: true, t: text });
          S.save(); paint();
          const r = await turn(c, true);
          if (!alive) return;
          if (r.won) toast('Mission réussie');
          await speak();
        } catch (e) { if (!alive) return; toast(e.message); return pause('Appuie pour reprendre'); }
      }
    };
    btn.onclick = async () => {
      if (!started) {
        V.unlock(); V.prime(); btn.disabled = true; st.textContent = 'J\'ouvre le micro';
        try { rec = new V.Recorder(); await rec.open(); }
        catch (e) { btn.disabled = false; st.textContent = e.message; return; }
        if (!alive) return rec.close();
        started = true; t0 = Date.now(); ticker = setInterval(clock, 1000);
        return loop(true);
      }
      V.unlock();
      if (phase === 'listen') rec.stop?.();
      else if (phase === 'speak') V.hush();
      else if (phase === 'idle') loop(false);
    };
    $('#sub').onclick = e => { set.subtitles = !set.subtitles; S.save(); e.currentTarget.setAttribute('aria-pressed', set.subtitles); paint(); };
    $('#hang').onclick = () => go(started && ch.msgs.some(x => x.me) ? `recap/${id}` : m ? `mission/${id}` : 'friends');
    paint();
    leave = () => { clock(); alive = false; clearInterval(ticker); rec?.close(); V.hush(); };
  },

  async connect() {
    const s = S.get();
    page('', `${head('Brancher l\'IA', 'today')}<p>Tchatche n'a pas de serveur : c'est toi qui choisis où tourne l'IA. Les deux options utilisent des modèles open source.</p>
      <section class="sect"><h2>Avec Groq</h2><p class="soft">Conseillé, surtout sur téléphone. Rapide, gratuit dans une limite quotidienne. Modèles GPT-OSS et Whisper.</p>
        <ol class="how"><li>Ouvre <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a> et crée un compte.</li><li>Appuie sur « Create API Key » et copie la clé.</li><li>Colle-la ici.</li></ol>
        <form id="k"><label class="field"><span>Ta clé Groq</span><input type="password" name="key" autocomplete="off" spellcheck="false" placeholder="gsk_" value="${esc(s.ai.key)}" required></label><button class="btn wide" style="margin-top:12px">Tester et brancher</button></form>
        <p class="note" id="kn" role="status"></p><p class="soft small">La clé reste dans ce navigateur. Tes messages et ta voix partent chez Groq pour être traités.</p></section>
      <section class="sect"><h2>Dans ton navigateur</h2><p class="soft">Sans compte, et rien ne quitte ton appareil. Il faut un ordinateur avec une carte graphique correcte et plus d'un gigaoctet à télécharger la première fois. Corrections moins fines. En test.</p>
        <button class="btn alt wide" id="loc">Charger l'IA locale</button><div class="meter" id="lm" hidden><i style="transform:scaleX(0)"></i></div><p class="note" id="ln" role="status"></p></section>`);
    $('#k').onsubmit = async e => {
      e.preventDefault(); const key = new FormData(e.target).get('key').trim(), n = $('#kn'), b = $('#k button');
      b.disabled = true; n.className = 'note'; n.textContent = 'Je teste ta clé';
      try {
        const models = await AI.checkKey(key);
        Object.assign(s.ai, { mode: 'groq', key, model: models[0] }); S.save();
        toast('IA branchée'); go('today');
      } catch (err) { n.className = 'note bad'; n.textContent = err.message; b.disabled = false; }
    };
    $('#loc').onclick = async () => {
      const n = $('#ln'), b = $('#loc'), bar = $('#lm');
      n.className = 'note';
      if (!await AI.canRunLocal()) { n.className = 'note bad'; n.textContent = 'Ce navigateur ne le permet pas. Prends l\'option Groq.'; return; }
      b.disabled = true; bar.hidden = false; n.textContent = 'Téléchargement en cours, garde cette page ouverte.';
      try {
        await AI.loadLocal(p => { const i = $('#lm i'); if (i) i.style.transform = `scaleX(${p})`; });
        s.ai.mode = 'local'; S.save(); toast('IA locale prête'); if (location.hash === '#connect') go('today');
      } catch (err) { n.className = 'note bad'; n.textContent = err.message; b.disabled = false; bar.hidden = true; }
    };
  },

  settings() {
    const s = S.get(), v = s.voice;
    const opt = (name, val, cur, b, p) => `<label class="opt"><input type="radio" name="${name}" value="${val}" ${val === cur ? 'checked' : ''}><span><b>${b}</b><span>${p}</span></span></label>`;
    page('', `${head('Réglages', 'today')}
      <section><label class="field"><span>Ton prénom</span><input type="text" id="nm" value="${esc(s.user.name)}" autocomplete="given-name"></label></section>
      <section><fieldset class="themes"><legend>Affichage</legend>${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, n]) => `<label>${icon(k)}${n}<input class="sr" type="radio" name="th" value="${k}" ${k === s.theme ? 'checked' : ''}></label>`).join('')}</fieldset><p class="soft small" style="margin-top:8px">Auto suit le réglage de ton téléphone.</p></section>
      <section><fieldset><legend>Ton niveau</legend>${Object.entries(LEVELS).map(([k, l]) => opt('lv', k, s.user.level, l.name, l.hint)).join('')}</fieldset></section>
      <section><fieldset><legend>Ton anglais</legend>${opt('tn', 'street', s.user.tone, 'Comme les jeunes', 'Argot, raccourcis, vraie façon de parler entre potes. Les scènes pro restent propres.')}${opt('tn', 'classic', s.user.tone, 'Classique', 'Anglais courant, sans argot.')}</fieldset></section>
      <section class="sect"><h2>IA</h2><p>${s.ai.mode === 'groq' ? 'Branchée sur Groq.' : s.ai.mode === 'local' ? `IA locale (${AI.LOCAL_MODEL}).` : 'Pas encore branchée.'}</p><div id="md"></div><a class="btn alt" href="#connect">${s.ai.mode === 'none' ? 'Brancher l\'IA' : 'Changer'}</a></section>
      <section class="sect"><fieldset><legend>Voix de tes amis</legend>${opt('vo', 'auto', v.out, 'Automatique', 'Conseillé. Vraies voix enregistrées, et voix Groq pour les réponses en direct.')}${opt('vo', 'device', v.out, 'Voix de l\'appareil', 'Pour les réponses en direct. La qualité dépend de ton téléphone.')}${opt('vo', 'kokoro', v.out, 'Kokoro', 'Open source, une voix par personnage. Environ 90 Mo à télécharger, lente sur un petit téléphone.')}</fieldset>
        <p class="note" id="vn" role="status"></p>
        <label class="field"><span>Vitesse de parole</span><select id="rt">${[[0.75, 'Lente'], [0.95, 'Normale'], [1.1, 'Rapide']].map(([n, t]) => `<option value="${n}" ${n === v.rate ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <button class="btn alt" data-say="Hey! This is how I sound. Pretty good, right?" data-who="maya">${icon('ear')}Écouter un essai</button>
        <label class="opt"><input type="checkbox" id="hf" ${v.handsFree ? 'checked' : ''}><span><b>Mains libres pendant les appels</b><span>L'appli détecte quand tu as fini de parler. Décoche s'il y a du bruit autour de toi.</span></span></label></section>
      <section class="sect"><h2>Tes données</h2><p class="soft">Tout est gardé dans ce navigateur. Pour changer d'appareil, exporte puis importe. La clé Groq n'est pas dans le fichier.</p>
        <div class="actions two"><button class="btn alt" id="ex">Exporter</button><button class="btn alt" id="im">Importer</button></div><input type="file" id="fl" accept="application/json,.json" hidden>
        <button class="link" id="rs">Tout effacer</button></section>`);
    $('#nm').onchange = e => { s.user.name = e.target.value.trim().slice(0, 30); S.save(); };
    $$('[name=th]').forEach(r => r.onchange = () => { s.theme = r.value; S.save(); paintTheme(); });
    $$('[name=tn]').forEach(r => r.onchange = () => { s.user.tone = r.value; S.save(); });
    $$('[name=lv]').forEach(r => r.onchange = () => { s.user.level = r.value; S.save(); });
    $('#rt').onchange = e => { v.rate = +e.target.value; S.save(); };
    $('#hf').onchange = e => { v.handsFree = e.target.checked; S.save(); };
    $$('[name=vo]').forEach(r => r.onchange = async () => {
      const n = $('#vn');
      if (r.value !== 'kokoro') { v.out = r.value; S.save(); n.textContent = ''; return; }
      n.className = 'note'; n.textContent = 'Téléchargement de Kokoro';
      try {
        await V.preload('tts', p => { n.textContent = `Téléchargement de Kokoro : ${Math.round(p * 100)} %`; });
        v.out = 'kokoro'; S.save(); n.className = 'note good'; n.textContent = 'Kokoro est prêt.';
      } catch (e) { n.className = 'note bad'; n.textContent = e.message; v.out = 'auto'; S.save(); if ($('[name=vo][value=auto]')) $('[name=vo][value=auto]').checked = true; }
    });
    $('#ex').onclick = () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([S.exportData()], { type: 'application/json' }));
      a.download = `tchatche-${S.dayKey()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    $('#im').onclick = () => $('#fl').click();
    $('#fl').onchange = async e => { try { S.importData(await e.target.files[0].text()); toast('Données importées'); paintTheme(); views.settings(); } catch { toast('Ce fichier n\'est pas un export Tchatche.'); } };
    let sure = false;
    $('#rs').onclick = e => { if (!sure) { sure = true; e.target.textContent = 'Appuie encore pour tout effacer, sans retour possible'; return; } S.reset(); paintTheme(); go('welcome'); };
    if (s.ai.mode === 'groq') AI.checkKey(s.ai.key).then(list => {
      const box = $('#md'); if (!box) return;
      box.innerHTML = `<label class="field"><span>Modèle</span><select id="ml">${[...new Set([s.ai.model, ...list])].filter(Boolean).map(x => `<option ${x === s.ai.model ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
      $('#ml').onchange = e => { s.ai.model = e.target.value; S.save(); };
    }).catch(() => {});
  },

  welcome() {
    const s = S.get();
    page('', `<div class="hero">${Object.keys(FRIENDS).map(avatar).join('')}</div>
      <div><h1>L'anglais que les jeunes parlent</h1><p style="margin-top:12px">Pas celui du collège. Tu écris ou tu appelles, on te répond comme un pote. Tes fautes passent au <span class="hl">surligneur</span>, sans couper la conversation.</p></div>
      <form id="w"><label class="field"><span>Ton prénom</span><input type="text" name="n" autocomplete="given-name" maxlength="30" value="${esc(s.user.name)}"></label>
      <fieldset style="margin-top:22px"><legend>Ton anglais aujourd'hui</legend>${Object.entries(LEVELS).map(([k, l]) => `<label class="opt"><input type="radio" name="l" value="${k}" ${k === s.user.level ? 'checked' : ''}><span><b>${l.name}</b><span>${l.hint}</span></span></label>`).join('')}</fieldset>
      <button class="btn wide" style="margin-top:22px">C'est parti</button></form>`);
    $('#w').onsubmit = e => {
      e.preventDefault(); const d = new FormData(e.target);
      Object.assign(s.user, { name: d.get('n').trim(), level: d.get('l'), ready: true });
      MISSIONS[0].phrases.forEach(([en, fr]) => S.addWord(en, fr));
      S.save(); go(AI.ready() ? 'today' : 'connect');
    };
  }
};

let playing = 0;
async function listen(text, who, btn) {
  const n = ++playing;
  $$('.playing').forEach(b => b.classList.remove('playing'));
  btn?.classList.add('playing');
  if (!clipFor(text)) V.prime();
  try { await V.say(text, who); } catch (e) { toast(e.message); }
  if (n === playing) btn?.classList.remove('playing');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-say]');
  if (b) listen(b.dataset.say, b.dataset.who, b);
});

function route() {
  leave?.(); leave = null; V.hush();
  const [name, arg] = location.hash.slice(1).split('/');
  if (!S.get().user.ready && name !== 'welcome') return go('welcome');
  if (!Object.hasOwn(views, name)) return go('today');
  views[name](arg);
  if (name !== 'chat') scrollTo(0, 0);
  document.title = `${{ today: 'Aujourd\'hui', friends: 'Parler', program: 'Programme', notebook: 'Carnet', slang: 'Argot', settings: 'Réglages', connect: 'Brancher l\'IA' }[name] || (getMission(arg)?.title ?? FRIENDS[arg]?.name ?? 'Tchatche')} · Tchatche`;
}
addEventListener('hashchange', route);
addEventListener('pagehide', () => S.save());
if ('speechSynthesis' in window) speechSynthesis.getVoices();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
route();
