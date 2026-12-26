// Storage layer. Production: private Vercel Blob store (data never touches the repo).
// Local dev (no BLOB_READ_WRITE_TOKEN): files under .data/ so the same code can be exercised.
import { put, get, list, del, BlobPreconditionFailedError } from '@vercel/blob';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { emptyState, applyOp, normalizeState } from '../shared/logic.js';

const STATE_PATH = 'data/closet.json';
const LOCAL = !process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL_DIR = process.env.CLOSET_DATA_DIR || path.join(process.cwd(), '.data');
export const storageMode = () => (LOCAL ? 'local-files' : 'vercel-blob');

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks);
}

export async function readBlob(pathname) {
  if (LOCAL) {
    try {
      const buf = await fs.readFile(path.join(LOCAL_DIR, pathname));
      return { buf, etag: crypto.createHash('md5').update(buf).digest('hex'), contentType: guessType(pathname) };
    } catch { return null; }
  }
  let r;
  try { r = await get(pathname, { access: 'private', useCache: false }); }
  catch (e) { if (/not.?found|404/i.test(String(e?.name) + String(e?.message))) return null; throw e; }
  if (!r || !r.stream) return null;
  return { buf: await streamToBuffer(r.stream), etag: String(r.blob.etag || '').replace(/^W\//, ''), contentType: r.blob.contentType };
}

export async function writeBlob(pathname, body, { contentType, ifMatch, mustNotExist } = {}) {
  if (LOCAL) {
    const f = path.join(LOCAL_DIR, pathname);
    await fs.mkdir(path.dirname(f), { recursive: true });
    if (ifMatch) {
      const cur = await readBlob(pathname);
      if (!cur || cur.etag !== ifMatch) throw new BlobPreconditionFailedError();
    }
    await fs.writeFile(f, body);
    return { pathname };
  }
  const opts = { access: 'private', contentType, addRandomSuffix: false, allowOverwrite: !mustNotExist };
  if (ifMatch) opts.ifMatch = ifMatch;
  return put(pathname, body, opts);
}

export async function listBlobs(prefix) {
  if (LOCAL) {
    try {
      const dir = path.join(LOCAL_DIR, prefix);
      const names = await fs.readdir(dir);
      const out = [];
      for (const n of names) { const st = await fs.stat(path.join(dir, n)); out.push({ pathname: prefix + n, size: st.size, uploadedAt: st.mtime }); }
      return out;
    } catch { return []; }
  }
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  return out;
}

export async function deleteBlob(pathname) {
  if (LOCAL) { try { await fs.unlink(path.join(LOCAL_DIR, pathname)); } catch {} return; }
  const all = await list({ prefix: pathname, limit: 5 });
  const hit = all.blobs.find(b => b.pathname === pathname);
  if (hit) await del(hit.url);
}

function guessType(p) {
  if (p.endsWith('.json')) return 'application/json';
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function loadState() {
  const r = await readBlob(STATE_PATH);
  if (!r) return { state: emptyState(), etag: null };
  return { state: normalizeState(JSON.parse(r.buf.toString('utf8'))), etag: r.etag };
}

// Apply ops atomically: read, apply, conditional write; retry if someone else wrote in between.
export async function mutate(ops) {
  let lastErr;
  for (let attempt = 0; attempt < 6; attempt++) {
    const { state, etag } = await loadState();
    const results = [];
    let next = state;
    for (const op of ops) { const r = applyOp(next, op); next = r.state; results.push(r.result ?? null); }
    next.rev = (state.rev || 0) + 1;
    next.updatedAt = new Date().toISOString();
    try {
      await writeBlob(STATE_PATH, JSON.stringify(next), { contentType: 'application/json', ifMatch: etag || undefined, mustNotExist: !etag });
      return { state: next, results };
    } catch (e) {
      lastErr = e;
      const conflict = e instanceof BlobPreconditionFailedError || /precondition|already exists|412|409/i.test(String(e?.message));
      if (!conflict) throw e;
      await new Promise(r => setTimeout(r, 80 * (attempt + 1)));
    }
  }
  throw lastErr || new Error('Could not save after several attempts');
}

export async function makeBackup(label) {
  const { state } = await loadState();
  const day = new Date().toISOString().slice(0, 10);
  const name = `backups/${day}${label ? '-' + label : ''}.json`;
  await writeBlob(name, JSON.stringify(state), { contentType: 'application/json' });
  // keep 60 most recent
  const all = (await listBlobs('backups/')).sort((a, b) => (a.pathname < b.pathname ? 1 : -1));
  for (const old of all.slice(60)) await deleteBlob(old.pathname);
  return { name, items: state.items.length, rev: state.rev };
}

export async function savePhoto(buf, contentType) {
  const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20);
  const ext = /png/.test(contentType) ? 'png' : /webp/.test(contentType) ? 'webp' : 'jpg';
  const pathname = `photos/${hash}.${ext}`;
  await writeBlob(pathname, buf, { contentType });
  return pathname;
}

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  if (Buffer.isBuffer(body)) return res.end(body);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export async function readBody(req, limit = 12 * 1024 * 1024) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw new Error('Body too large'); chunks.push(c); }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export async function importPhotoUrl(url) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) throw new Error('That link cannot be fetched');
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (closet photo import)', Accept: 'image/*' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`The image host answered ${r.status}`);
  const type = (r.headers.get('content-type') || '').split(';')[0];
  if (!/^image\/(jpeg|png|webp)/.test(type)) throw new Error('That link is not a JPEG, PNG or WebP image');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 8 * 1024 * 1024) throw new Error('Image is too large');
  return savePhoto(buf, type);
}
