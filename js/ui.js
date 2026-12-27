import { FRIENDS } from './content.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const P = {
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>', dark: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>', auto: '<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/>',
  sun: '<path d="M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z"/>', talk: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>',
  path: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3.5 3.5 0 0 0 0-7H9a3 3 0 0 1 0-5h6.500"/>',
  book: '<path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 3v18M12 8h4"/>',
  image: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><circle cx="9" cy="10" r="1.600"/><path d="M4 17l5-4.500 3.500 3 3-2.500 4.500 4"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  phone: '<path d="M5 4h4l1.500 5-2.500 1.500a12 12 0 0 0 5.500 5.500l1.500-2.500 5 1.500v4a1.500 1.500 0 0 1-1.500 1.500A16 16 0 0 1 3.500 5.500 1.500 1.500 0 0 1 5 4z"/>',
  hang: '<path d="M3 14.500c5-5 13-5 18 0l-2.500 2.500-3.500-1.500v-2.500a10 10 0 0 0-6 0v2.500L5.500 17z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', send: '<path d="M12 20V5M5.500 11.500 12 5l6.500 6.500"/>',
  ear: '<path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>', help: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900V15h7v-1.100A6 6 0 0 0 12 3z"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1.500" fill="currentColor"/>', plus: '<path d="M12 5v14M5 12h14"/>', bin: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  text: '<path d="M4 6h16v12H4zM7.500 14.500h4M14 14.500h2.500M7.500 11h9"/>', lang: '<path d="M4 6h9M8.500 4v2M11 6c-1 4-3.500 6.500-7 8M6 9c1 2.500 3 4 5.500 5M12.500 20l4-10 4 10M14 17h5"/>'
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

export const avatar = id => `<span class="av"><img src="img/${id}.webp" alt="${FRIENDS[id].name}" width="384" height="384" decoding="async"></span>`;

let t;
export function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(t); t = setTimeout(() => el.classList.remove('on'), 3200);
}
export const goalsList = (goals, done) => `<ul class="goals">${goals.map((g, i) =>
  `<li class="${done.includes(i) ? 'ok' : ''}"><span class="box">${icon('check')}</span><span>${esc(g[0])}${done.includes(i) ? '<span class="sr"> (réussi)</span>' : ''}</span></li>`).join('')}</ul>`;
/** Mots dits en français : la note discrète « comment ça se dit ». */
export const missing = (list, who) => (list || []).map(x => `<div class="mot"><p><span>${esc(x.fr)}</span><b lang="en">${esc(x.en)}</b></p><button class="icon" data-say="${esc(x.en)}" data-who="${who}" aria-label="Écouter : ${esc(x.en)}">${icon('ear')}</button></div>`).join('');
export const fixes = list => list.map(c => `<details class="fix"><summary>${c.whole ? '<span class="soft">Plutôt :</span>' : `<s>${esc(c.wrong)}</s>`} <b><span class="hl">${esc(c.right)}</span></b></summary><p>${esc(c.why)}</p></details>`).join('');
