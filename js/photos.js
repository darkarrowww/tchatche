/* Vraies photos libres de droits trouvées sur le web (Wikimedia Commons, puis Openverse). Jamais de personnes. */
const PEOPLE = /\b(selfie|woman|women|man|men|girl|boy|person|people|singer|actor|actress|rapper|celebrity|model|player|kid|child|baby|face|portrait|crowd)\b/i;
const text = html => new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent.trim().slice(0, 50);
const get = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
const pick = list => list[Math.floor(Math.random() * Math.min(3, list.length))];

async function commons(q) {
  const j = await get(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiextmetadatafilter=Artist|LicenseShortName&iiurlwidth=640&format=json&origin=*`);
  const ok = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => p.imageinfo?.[0])
    .filter(i => i && i.mime === 'image/jpeg' && i.width >= 600 && i.width / i.height < 2.2 && i.height / i.width < 1.8);
  const i = pick(ok);
  return i && { src: i.thumburl, page: i.descriptionurl, by: text(i.extmetadata?.Artist?.value), lic: text(i.extmetadata?.LicenseShortName?.value), from: 'Wikimedia Commons' };
}
async function openverse(q) {
  const j = await get(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=8&mature=false`);
  const i = pick((j.results || []).filter(x => x.thumbnail && x.width >= 600));
  return i && { src: i.thumbnail, page: i.foreign_landing_url, by: String(i.creator || '').slice(0, 50), lic: `CC ${String(i.license || '').toUpperCase()}`, from: 'Openverse' };
}
export async function findPhoto(q) {
  q = String(q || '').replace(/[^\p{L}\p{N} '-]/gu, ' ').trim().slice(0, 60);
  if (q.length < 3 || PEOPLE.test(q)) return null;
  for (const f of [commons, openverse]) { try { const r = await f(q); if (r) return { ...r, q }; } catch { /* source suivante */ } }
  return null;
}

/** Photo de l'utilisateur : une version à envoyer à l'IA, une petite à garder dans la discussion. */
export async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const make = (max, q) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  };
  return { big: make(1024, 0.8), thumb: make(360, 0.6) };
}
