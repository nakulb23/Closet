// Maintenance helpers used when loading the closet in bulk (photo lookup and photo setting).
// GET /api/tools?op=items | shopify | product | og | setphoto
import sharp from 'sharp';
import { loadState, mutate, savePhoto, send } from '../lib/store.js';
import { get, head } from '@vercel/blob';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
function safeUrl(u) {
  const x = new URL(u);
  if (!/^https?:$/.test(x.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(x.hostname) || x.hostname.endsWith('.internal')) throw new Error('That link cannot be fetched');
  return x;
}
async function getText(u, accept = 'text/html,application/json') {
  const r = await fetch(safeUrl(u), { headers: { 'User-Agent': UA, Accept: accept }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${new URL(u).hostname} answered ${r.status}`);
  return r.text();
}
// Same framing for every piece: trim the empty border, centre on a plain 4:5 canvas, whole garment visible.
export async function normalize(buf, { flip = false } = {}) {
  const base = sharp(buf, { failOn: 'none' }).rotate().flatten({ background: '#ffffff' });
  const { data, info } = await base.clone().resize(64, 64, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const i = (y * info.width + x) * info.channels; return [data[i], data[i + 1], data[i + 2]]; };
  const cs = [px(1, 1), px(62, 1), px(1, 62), px(62, 62)];
  const avg = [0, 1, 2].map(i => Math.round(cs.reduce((a, c) => a + c[i], 0) / 4));
  const spread = Math.max(...cs.map(c => Math.abs(c[0] - avg[0]) + Math.abs(c[1] - avg[1]) + Math.abs(c[2] - avg[2])));
  const plain = Math.min(...avg) > 215 && spread < 24;
  const bg = plain ? { r: avg[0], g: avg[1], b: avg[2] } : { r: 255, g: 255, b: 255 };
  let img = base;
  if (plain) { try { const t = await base.clone().trim({ background: bg, threshold: 18 }).toBuffer(); const m = await sharp(t).metadata(); if (m.width > 40 && m.height > 40) img = sharp(t); } catch {} }
  if (flip) img = img.flop();
  const inner = await img.resize(840, 1050, { fit: 'inside', withoutEnlargement: false }).toBuffer();
  const m = await sharp(inner).metadata();
  const out = await sharp({ create: { width: 1000, height: 1250, channels: 3, background: bg } })
    .composite([{ input: inner, left: Math.round((1000 - m.width) / 2), top: Math.round((1250 - m.height) / 2) }]).jpeg({ quality: 90 }).toBuffer();
  return { out, plain };
}

export default async function handler(req, res) {
  try {
    const q = new URL(req.url, 'http://x').searchParams; const op = q.get('op');
    if (op === 'etag') { const g = await get('data/closet.json', { access: 'private', useCache: false }); let h = null, he = null; try { h = await head('data/closet.json'); } catch (e) { he = String(e.message); } return send(res, 200, { get: g?.blob?.etag, getKeys: Object.keys(g?.blob || {}), head: h?.etag, headErr: he, hdr: g?.headers?.get?.('etag') }); }
    if (op === 'items') {
      const { state } = await loadState();
      return send(res, 200, { count: state.items.length, items: state.items.map(i => [i.id, i.brand, i.name, i.color, i.kind, i.photo ? 'photo' : '-'].join(' | ')) });
    }
    if (op === 'ddg') {
      const html = await getText('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q.get('q')));
      const out = [...html.matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)].slice(0, 8).map(m => { let u = m[1].replace(/&amp;/g, '&'); const k = /uddg=([^&]+)/.exec(u); if (k) u = decodeURIComponent(k[1]); return [m[2].replace(/<[^>]+>/g, '').slice(0, 70), u]; });
      return send(res, 200, { results: out });
    }
    if (op === 'shopify') {
      const store = q.get('store'); const j = JSON.parse(await getText(`https://${store}/search/suggest.json?q=${encodeURIComponent(q.get('q'))}&resources[type]=product&resources[limit]=8`));
      const ps = j?.resources?.results?.products || [];
      return send(res, 200, { results: ps.map(p => ({ title: p.title, url: `https://${store}${(p.url || '').split('?')[0]}`, image: p.image || p.featured_image?.url })) });
    }
    if (op === 'product') {
      const j = JSON.parse(await getText(q.get('url').split('?')[0].replace(/\/$/, '') + '.json'));
      return send(res, 200, { title: j.product.title, images: j.product.images.map(i => ({ src: i.src.split('?')[0], alt: i.alt, w: i.width, h: i.height })) });
    }
    if (op === 'og') {
      const html = (await getText(q.get('url'))).slice(0, 2500000);
      const metas = [...html.matchAll(/<meta[^>]+(?:property|name)=["'](og:image(?::secure_url)?|og:title|twitter:image)["'][^>]+content=["']([^"']+)/gi)].map(m => [m[1], m[2].replace(/&amp;/g, '&')]);
      const imgs = [...new Set([...html.matchAll(/https?:\\?\/\\?\/[^"'\s\\<>]+?\.(?:jpe?g|png|webp)(?:\?[^"'\s\\<>]*)?/gi)].map(m => m[0].replace(/\\\//g, '/')))].filter(u => !/sprite|icon|logo|favicon|badge|flag/i.test(u)).slice(0, Number(q.get('n')) || 40);
      const f = q.get('filter'); return send(res, 200, { metas, images: f ? imgs.filter(u => new RegExp(f, 'i').test(u)) : imgs });
    }
    if (op === 'setmany') {
      if (q.get('do') !== '1') return send(res, 400, { error: 'Add do=1 to confirm' });
      const rows = JSON.parse(Buffer.from(q.get('data'), 'base64url').toString('utf8'));
      const done = await Promise.all(rows.map(async ([id, url, page, flip, patchExtra]) => {
        try {
          const r = await fetch(safeUrl(url), { headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/*,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
          if (!r.ok) throw new Error(`host answered ${r.status}`);
          const type = (r.headers.get('content-type') || '').split(';')[0]; if (!/^image\//.test(type)) throw new Error('not an image: ' + type);
          const raw = Buffer.from(await r.arrayBuffer());
          const storePath = await savePhoto(await sharp(raw, { failOn: 'none' }).rotate().flatten({ background: '#fff' }).resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer(), 'image/jpeg');
          const { out, plain } = await normalize(raw, { flip: !!flip });
          const path = await savePhoto(out, 'image/jpeg');
          const patch = { photo: path, storePhoto: storePath, photoKind: 'store', ...(patchExtra || {}) }; if (page) patch.url = page;
          return { id, ok: true, plain, ops: String(id).split(',').map(x => ({ op: 'item.update', id: x, patch })) };
        } catch (e) { return { id, ok: false, error: String(e.message || e) }; }
      }));
      const ops = done.filter(d => d.ok).flatMap(d => d.ops);
      if (ops.length) await mutate(ops);
      return send(res, 200, { results: done.map(d => d.ok ? `${d.id} ok${d.plain ? '' : ' (busy background)'}` : `${d.id} FAILED ${d.error}`) });
    }
    if (op === 'patch') {
      if (q.get('do') !== '1') return send(res, 400, { error: 'Add do=1 to confirm' });
      const rows = JSON.parse(Buffer.from(q.get('data'), 'base64url').toString('utf8'));
      await mutate(rows.map(([id, patch]) => ({ op: 'item.update', id, patch })));
      return send(res, 200, { ok: true, n: rows.length });
    }
    if (op === 'sheet') {
      const { state } = await loadState();
      const page = Number(q.get('page') || 0), per = 12, cols = 4, W = 300, H = 375, LH = 44;
      const withP = state.items.filter(i => i.photo); const its = withP.slice(page * per, page * per + per);
      const comps = [];
      for (let k = 0; k < its.length; k++) {
        const it = its[k]; const x = (k % cols) * W, y = Math.floor(k / cols) * (H + LH);
        const blob = await (await import('../lib/store.js')).readBlob(it.photo); if (!blob) continue;
        comps.push({ input: await sharp(blob.buf).resize(W - 8, H - 8, { fit: 'contain', background: '#ffffff' }).toBuffer(), left: x + 4, top: y + 4 });
        const label = `${it.brand} · ${it.name}`.slice(0, 44).replace(/&/g, '&amp;').replace(/</g, '&lt;'); const l2 = `${it.color || '?'} · ${it.kind}`.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${LH}"><rect width="100%" height="100%" fill="#eee"/><text x="6" y="17" font-family="sans-serif" font-size="12" fill="#111">${label}</text><text x="6" y="35" font-family="sans-serif" font-size="12" fill="#555">${l2}</text></svg>`), left: x, top: y + H });
      }
      const rowsN = Math.max(1, Math.ceil(its.length / cols));
      const out = await sharp({ create: { width: cols * W, height: rowsN * (H + LH), channels: 3, background: '#cccccc' } }).composite(comps).jpeg({ quality: 82 }).toBuffer();
      return send(res, 200, out, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Total-With-Photo': String(withP.length) });
    }
    if (op === 'setphoto') {
      if (q.get('do') !== '1') return send(res, 400, { error: 'Add do=1 to confirm' });
      const r = await fetch(safeUrl(q.get('url')), { headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/*,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`Image host answered ${r.status}`);
      const type = (r.headers.get('content-type') || '').split(';')[0];
      if (!/^image\//.test(type)) throw new Error('Not an image: ' + type);
      const raw = Buffer.from(await r.arrayBuffer());
      const rawJpg = await sharp(raw, { failOn: 'none' }).rotate().flatten({ background: '#fff' }).resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
      const storePath = await savePhoto(rawJpg, 'image/jpeg');
      const { out, plain } = await normalize(raw, { flip: q.get('flip') === '1' });
      const path = await savePhoto(out, 'image/jpeg');
      const ids = q.get('id').split(',');
      const patch = { photo: path, storePhoto: storePath, photoKind: q.get('kind') || 'store' }; if (q.get('page')) patch.url = q.get('page');
      await mutate(ids.map(id => ({ op: 'item.update', id, patch })));
      return send(res, 200, { ok: true, ids, photo: path, plainBackground: plain });
    }
    send(res, 400, { error: 'Unknown op' });
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}
