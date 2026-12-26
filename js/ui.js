import { FRIENDS } from './content.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const P = {
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>', dark: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>', auto: '<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/>',
  sun: '<path d="M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z"/>', talk: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>',
  path: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3.5 3.5 0 0 0 0-7H9a3 3 0 0 1 0-5h6.500"/>',
  book: '<path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 3v18M12 8h4"/>',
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

const HAIR = {
  bun: { back: '<circle cx="50" cy="15" r="11"/><path d="M25 48a25 27 0 0 1 50 0v8H25z"/>', front: '<path d="M27 45c4-15 14-19 23-19s19 4 23 19c-9-3-15-7-19-12-6 7-15 11-27 12z"/>' },
  cap: { back: '<path d="M28 42h44v10H28z"/>', front: '', cap: true },
  bob: { back: '<path d="M22 70V46a28 29 0 0 1 56 0v24z"/>', front: '<path d="M27 47c1-15 11-22 23-22s22 7 23 22c-7-1-12-4-14-9-7 6-18 9-32 9z"/>' },
  short: { back: '<path d="M27 50V42a23 21 0 0 1 46 0v8z"/>', front: '<path d="M28 43c2-12 11-18 22-18s20 6 22 18c-8-6-14-7-22-7s-14 1-22 7z"/>' }
};
export function avatar(id) {
  const { look: k, name } = FRIENDS[id], h = HAIR[k.style];
  return `<span class="av"><svg viewBox="0 0 100 100" role="img" aria-label="${name}">
  <rect width="100" height="100" fill="${k.bg}"/><g fill="${k.hair}">${h.back}</g>
  <path d="M14 100c0-18 16-25 36-25s36 7 36 25z" fill="${k.top}"/><path d="M42 64h16v13a8 8 0 0 1-16 0z" fill="${k.skin}"/>
  <rect x="29" y="28" width="42" height="44" rx="20" fill="${k.skin}"/><g fill="${k.hair}">${h.front}</g>
  ${h.cap ? `<path d="M27 40a23 20 0 0 1 46 0z" fill="${k.top}"/><path d="M46 36h32a4 4 0 0 1 0 8H46z" fill="${k.top}"/>` : ''}
  <g fill="#1B1720"><circle cx="42" cy="51" r="2.600"/><circle cx="58" cy="51" r="2.600"/></g>
  <path d="M43 60q7 6 14 0" fill="none" stroke="#1B1720" stroke-width="2.400" stroke-linecap="round"/></svg></span>`;
}

let t;
export function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(t); t = setTimeout(() => el.classList.remove('on'), 3200);
}
export const goalsList = (goals, done) => `<ul class="goals">${goals.map((g, i) =>
  `<li class="${done.includes(i) ? 'ok' : ''}"><span class="box">${icon('check')}</span><span>${esc(g[0])}${done.includes(i) ? '<span class="sr"> (réussi)</span>' : ''}</span></li>`).join('')}</ul>`;
export const fixes = list => list.map(c => `<details class="fix"><summary><s>${esc(c.wrong)}</s> <b><span class="hl">${esc(c.right)}</span></b></summary><p>${esc(c.why)}</p></details>`).join('');
