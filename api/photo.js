// GET /api/photo?p=photos/abc.jpg  -> streams a stored photo (store is private)
// POST {dataUrl} or {url}           -> stores a photo, returns {path}
import { readBlob, savePhoto, send, readBody } from '../lib/store.js';

const OK_TYPES = /^image\/(jpeg|png|webp|avif|gif)/;
function isPublicHttpUrl(u) {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol)) return false;
    const h = x.hostname;
    if (h === 'localhost' || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) || h.endsWith('.internal') || h.includes(':')) return false;
    return true;
  } catch { return false; }
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const p = String(new URL(req.url, 'http://x').searchParams.get('p') || '');
      if (!/^photos\/[a-z0-9]+\.(jpg|png|webp)$/.test(p)) return send(res, 400, { error: 'Bad photo path' });
      const r = await readBlob(p);
      if (!r) return send(res, 404, { error: 'Photo not found' });
      return send(res, 200, r.buf, { 'Content-Type': r.contentType || 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      let buf, type;
      if (body.dataUrl) {
        const m = /^data:(image\/[a-z+]+);base64,(.+)$/s.exec(body.dataUrl);
        if (!m) return send(res, 400, { error: 'Not an image' });
        type = m[1]; buf = Buffer.from(m[2], 'base64');
      } else if (body.url) {
        if (!isPublicHttpUrl(body.url)) return send(res, 400, { error: 'That link cannot be fetched' });
        const r = await fetch(body.url, { headers: { 'User-Agent': 'Mozilla/5.0 (closet photo import)', Accept: 'image/*' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
        if (!r.ok) return send(res, 502, { error: `The image host answered ${r.status}` });
        type = (r.headers.get('content-type') || '').split(';')[0];
        if (!OK_TYPES.test(type)) return send(res, 415, { error: 'That link is not an image' });
        buf = Buffer.from(await r.arrayBuffer());
      } else return send(res, 400, { error: 'Send dataUrl or url' });
      if (!OK_TYPES.test(type)) return send(res, 415, { error: 'Unsupported image type' });
      if (buf.length > 8 * 1024 * 1024) return send(res, 413, { error: 'Image is too large' });
      const path = await savePhoto(buf, type === 'image/png' ? 'image/png' : type === 'image/webp' ? 'image/webp' : 'image/jpeg');
      return send(res, 200, { path });
    }
    send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e?.message || e) });
  }
}
