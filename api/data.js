import { loadState, mutate, send, readBody, storageMode } from '../lib/store.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const { state } = await loadState();
      return send(res, 200, { state, storage: storageMode() });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const ops = Array.isArray(body.ops) ? body.ops : [];
      if (!ops.length) return send(res, 400, { error: 'No changes sent' });
      const { state, results } = await mutate(ops);
      return send(res, 200, { state, results });
    }
    send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e?.message || e) });
  }
}
