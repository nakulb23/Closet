import * as L from '/shared/logic.js';
export { L };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (n) => (n == null ? '' : '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0 }));
export const fmtDate = (iso, o = { month: 'short', day: 'numeric', year: 'numeric' }) => (iso ? new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', o) : '');
export const localToday = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

export const icons = {
  closet: '<svg viewBox="0 0 24 24"><path d="M12 7a2 2 0 1 1 1.4 1.9L12 9.6v1.6l8.2 4.6c.9.5.5 1.9-.5 1.9H4.3c-1 0-1.4-1.4-.5-1.9L12 11.2"/></svg>',
  outfits: '<svg viewBox="0 0 24 24"><path d="M8 3 3.5 6l2 3.5L7.5 8.5V20h9V8.5l2 1L20.5 6 16 3a4 4 0 0 1-8 0Z"/></svg>',
  planner: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  manage: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
  buy: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.6 0 2.7-1 3.6-2.3M20 7h-3c-1.6 0-2.7 1-3.6 2.3M17 4l3 3-3 3M17 14l3 3-3 3"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  fwd: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
};

// ---------- app state ----------
export const app = {
  state: L.emptyState(), ready: false, tab: 'closet', storage: '', save: 'ok',
  ui: { closet: { q: '', type: 'all', color: '', sort: 'new' }, outfits: { mode: 'build', picked: [], weather: '', occasion: '', seed: 1, deck: null, planDate: null }, planner: { mode: 'week', week: null }, manage: { mode: 'home', editId: null, draft: null }, buy: { check: null } },
  render: () => {},
};
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach(fn => fn());

let toastT;
export function toast(msg, bad = false) {
  const el = $('#toast'); el.textContent = msg; el.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (el.className = ''), bad ? 4200 : 2200);
}
function setSave(s) { app.save = s; $$('.savechip').forEach(el => { el.className = 'savechip ' + (s === 'ok' ? '' : s); el.lastChild.textContent = s === 'ok' ? 'Saved' : s === 'busy' ? 'Saving…' : 'Not saved'; }); }

export async function load() {
  const r = await fetch('/api/data', { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not open the closet (' + r.status + ')');
  const j = await r.json(); app.state = L.normalizeState(j.state); app.storage = j.storage; app.ready = true; emit();
}

// Every change: apply locally right away, send to the server, then take the server's copy as truth.
let queue = Promise.resolve();
export function commit(ops, okMsg) {
  if (!Array.isArray(ops)) ops = [ops];
  const before = app.state; let results = [];
  try { let s = app.state; for (const op of ops) { const r = L.applyOp(s, op); s = r.state; results.push(r.result); } app.state = s; }
  catch (e) { toast(e.message, true); return Promise.reject(e); }
  emit(); setSave('busy');
  const p = queue.then(async () => {
    const r = await fetch('/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Save failed (' + r.status + ')');
    app.state = L.normalizeState(j.state); setSave('ok'); emit(); if (okMsg) toast(okMsg);
    return j.results;
  });
  queue = p.catch(async (e) => {
    setSave('bad'); toast('Not saved: ' + e.message, true);
    try { await load(); setSave('ok'); } catch { app.state = before; emit(); }
  });
  return p;
}

// ---------- shared view bits ----------
export const item = (id) => app.state.items.find(i => i.id === id);
export const photoSrc = (it) => (it && it.photo ? '/api/photo?p=' + encodeURIComponent(it.photo) : '');
export const dot = (fam, cls = '') => `<i class="dot ${cls} ${fam === 'multi' ? 'multi' : ''}" style="${fam === 'multi' ? '' : 'background:' + (L.COLORS[fam] || '#ccc')}" title="${esc(colorName(fam))}"></i>`;
export const colorName = (fam) => L.COLOR_LABEL[fam] || (fam ? fam[0].toUpperCase() + fam.slice(1) : '');
export function photoBox(it) {
  const src = photoSrc(it);
  return `<div class="ph">${src ? `<img loading="lazy" src="${src}" alt="${esc(L.describeItem(it))}">` : `<div class="none">${dot(it.colorFamily)}<span>${esc(L.KIND_LABEL[it.kind])}<br>No photo yet</span></div>`}</div>`;
}
export function pieceCard(it, { badge = '', cls = '', act = 'open' } = {}) {
  return `<button class="piece ${cls}" data-act="${act}" data-id="${it.id}">${badge}${photoBox(it)}<div class="meta"><div class="b">${esc(it.brand || L.KIND_LABEL[it.kind])}</div><div class="n">${esc(it.name)}</div></div></button>`;
}
export function collage(ids) {
  const its = ids.map(item).filter(Boolean).slice(0, 6);
  return `<div class="collage n${its.length}">${its.map(it => `<div class="c">${photoSrc(it) ? `<img loading="lazy" src="${photoSrc(it)}" alt="${esc(L.describeItem(it))}">` : `<div class="t">${dot(it.colorFamily, 'xs')} ${esc(it.name)}</div>`}</div>`).join('')}</div>`;
}
export function thumbs(ids) {
  return `<div class="thumbs">${ids.map(item).filter(Boolean).map(it => `<div class="th" title="${esc(L.describeItem(it))}">${photoSrc(it) ? `<img loading="lazy" src="${photoSrc(it)}" alt="${esc(L.describeItem(it))}">` : esc(it.name.slice(0, 18))}</div>`).join('')}</div>`;
}
export const saveChip = () => `<span class="savechip ${app.save === 'ok' ? '' : app.save}"><i></i>${app.save === 'ok' ? 'Saved' : app.save === 'busy' ? 'Saving…' : 'Not saved'}</span>`;
export const options = (list, cur, label = (x) => x) => list.map(v => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label(v))}</option>`).join('');
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

// ---------- bottom sheet / dialog ----------
export function sheet(title, html, onMount) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="scrim" data-close></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="top"><h2>${esc(title)}</h2><button class="iconbtn" data-close aria-label="Close">${icons.x}</button></div><div class="body">${html}</div></div>`;
  root.onclick = (e) => { if (e.target.closest('[data-close]')) closeSheet(); };
  document.body.style.overflow = 'hidden';
  if (onMount) onMount($('.sheet .body', root));
  return $('.sheet .body', root);
}
export function closeSheet() { $('#sheet-root').innerHTML = ''; document.body.style.overflow = ''; }
export function go(tab, patch) { app.tab = tab; if (patch) Object.assign(app.ui[tab], patch); history.replaceState(null, '', '#' + tab); emit(); window.scrollTo(0, 0); }

// ---------- photos ----------
// Every photo is normalised the same way: whole garment visible, centred on a plain 4:5 canvas.
export function loadImage(src) { return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error('Could not read that image')); im.src = src; }); }
export async function normalizePhoto(src, { flip = false } = {}) {
  const im = await loadImage(src);
  const W = 1000, H = 1250, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  // read the source corners: if the store photo already sits on a near-white ground, keep that exact tone
  const t = document.createElement('canvas'); t.width = im.naturalWidth; t.height = im.naturalHeight; const tg = t.getContext('2d'); tg.drawImage(im, 0, 0);
  let bg = [255, 255, 255];
  try {
    const pts = [[2, 2], [t.width - 3, 2], [2, t.height - 3], [t.width - 3, t.height - 3]].map(([x, y]) => tg.getImageData(x, y, 1, 1).data);
    const avg = [0, 1, 2].map(i => Math.round(pts.reduce((a, p) => a + p[i], 0) / 4));
    const spread = Math.max(...pts.map(p => Math.abs(p[0] - avg[0]) + Math.abs(p[1] - avg[1]) + Math.abs(p[2] - avg[2])));
    if (pts.every(p => p[3] > 250) && Math.min(...avg) > 225 && spread < 18) bg = avg;
  } catch {}
  g.fillStyle = `rgb(${bg.join(',')})`; g.fillRect(0, 0, W, H);
  // trim the empty border so every garment fills the frame the same way
  let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight;
  try {
    const k = Math.min(1, 240 / Math.max(sw, sh)), sm = document.createElement('canvas');
    sm.width = Math.max(1, Math.round(sw * k)); sm.height = Math.max(1, Math.round(sh * k));
    const sg = sm.getContext('2d'); sg.drawImage(im, 0, 0, sm.width, sm.height);
    const d = sg.getImageData(0, 0, sm.width, sm.height).data, ref = [d[0], d[1], d[2]];
    let x0 = sm.width, y0 = sm.height, x1 = -1, y1 = -1;
    for (let y = 0; y < sm.height; y++) for (let x = 0; x < sm.width; x++) {
      const i = (y * sm.width + x) * 4;
      if (d[i + 3] > 20 && Math.abs(d[i] - ref[0]) + Math.abs(d[i + 1] - ref[1]) + Math.abs(d[i + 2] - ref[2]) > 36) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 > x0 && y1 > y0 && (x1 - x0) * (y1 - y0) > sm.width * sm.height * 0.04) { sx = x0 / k; sy = y0 / k; sw = (x1 - x0 + 1) / k; sh = (y1 - y0 + 1) / k; }
  } catch {}
  const m = 0.08, s = Math.min((W * (1 - 2 * m)) / sw, (H * (1 - 2 * m)) / sh);
  const w = sw * s, h = sh * s;
  g.save(); if (flip) { g.translate(W, 0); g.scale(-1, 1); }
  g.imageSmoothingQuality = 'high'; g.drawImage(im, sx, sy, sw, sh, (W - w) / 2, (H - h) / 2, w, h); g.restore();
  return c.toDataURL('image/jpeg', 0.9);
}
export const fileToDataUrl = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Could not read that file')); r.readAsDataURL(file); });
export async function uploadPhoto(payload) {
  const r = await fetch('/api/photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Photo upload failed');
  return j.path;
}
// Import from a link: the server copies the image (stores keep photos on other domains), then we normalise it here.
export async function photoFromUrl(url, opts) { const raw = await uploadPhoto({ url }); const norm = await normalizePhoto('/api/photo?p=' + encodeURIComponent(raw), opts); return { raw, path: await uploadPhoto({ dataUrl: norm }) }; }
export async function photoFromFile(file, opts) { const norm = await normalizePhoto(await fileToDataUrl(file), opts); return { path: await uploadPhoto({ dataUrl: norm }) }; }
