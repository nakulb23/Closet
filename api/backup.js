// GET            -> (Vercel cron, daily) writes backups/YYYY-MM-DD.json
// GET ?list=1    -> list backups        GET ?get=backups/x.json -> download one
// POST {action:'now'} | {action:'restore', name}
import { makeBackup, listBlobs, readBlob, mutate, send, readBody } from '../lib/store.js';

export default async function handler(req, res) {
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    if (req.method === 'GET' && q.get('list')) {
      const all = (await listBlobs('backups/')).map(b => ({ name: b.pathname, size: b.size, at: b.uploadedAt })).sort((a, b) => (a.name < b.name ? 1 : -1));
      return send(res, 200, { backups: all });
    }
    if (req.method === 'GET' && q.get('get')) {
      const name = String(q.get('get'));
      if (!/^backups\/[\w.-]+\.json$/.test(name)) return send(res, 400, { error: 'Bad backup name' });
      const r = await readBlob(name);
      if (!r) return send(res, 404, { error: 'Backup not found' });
      return send(res, 200, r.buf, { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="${name.split('/')[1]}"` });
    }
    if (req.method === 'GET') return send(res, 200, { ok: true, ...(await makeBackup()) });
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (body.action === 'now') return send(res, 200, { ok: true, ...(await makeBackup('manual-' + Date.now().toString(36))) });
      if (body.action === 'restore') {
        if (!/^backups\/[\w.-]+\.json$/.test(String(body.name))) return send(res, 400, { error: 'Bad backup name' });
        const r = await readBlob(body.name);
        if (!r) return send(res, 404, { error: 'Backup not found' });
        await makeBackup('before-restore-' + Date.now().toString(36));
        const { state } = await mutate([{ op: 'state.replace', state: JSON.parse(r.buf.toString('utf8')) }]);
        return send(res, 200, { ok: true, state });
      }
      return send(res, 400, { error: 'Unknown action' });
    }
    send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e?.message || e) });
  }
}
