/* Voix enregistrées avec Kokoro (Apache 2.0). Un fichier par phrase fixe de l'appli. */
import { CLIPS } from './clips-list.js';
export const norm = t => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function clipId(text) {
  let h = 0x811c9dc5;
  for (const c of norm(text)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
export const clipFor = text => { const id = clipId(text); return CLIPS.has(id) ? new URL(`../audio/${id}.mp3`, import.meta.url).href : null; };
