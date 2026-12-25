// Closet connector: a Model Context Protocol server (Streamable HTTP, stateless) so Claude can
// read and change the closet on the owner's existing Claude plan. No AI runs here.
import { loadState, mutate, importPhotoUrl, readBody } from '../lib/store.js';
import { generateOutfits, wearCounts, closetStats, findGaps, checkPurchase, describeItem, KINDS, COLORS, WEATHERS, OCCASIONS, todayISO, addDays } from '../shared/logic.js';

const str = (d) => ({ type: 'string', description: d });
const ids = (d) => ({ type: 'array', items: { type: 'string' }, description: d });
const KIND_LIST = Object.keys(KINDS), COLOR_LIST = Object.keys(COLORS);
const pieceProps = {
  brand: str('Brand'), name: str('Item name, e.g. "Slim Travel Jean"'),
  kind: { type: 'string', enum: KIND_LIST, description: 'Garment kind' },
  color: str('Color as the store names it'), color_family: { type: 'string', enum: COLOR_LIST, description: 'Closest basic color' },
  size: str('Size'), price: { type: 'number', description: 'Price paid in USD' }, date: str('Purchase date YYYY-MM-DD'),
  photo_url: str('Public https link to a product photo (JPEG/PNG/WebP). It is copied into the closet.'),
  url: str('Product page link'), notes: str('Notes'),
};
const TOOLS = [
  { name: 'get_closet', description: 'List the pieces in the closet with ids, type, color, size and wear counts. Call this before suggesting outfits.', inputSchema: { type: 'object', properties: { type: { type: 'string', enum: ['top', 'layer', 'outer', 'bottom', 'shoes', 'accessory'] }, color_family: { type: 'string', enum: COLOR_LIST }, search: str('Text to match in brand or name') } } },
  { name: 'get_overview', description: 'Closet summary: counts, style notes, saved looks, key gaps and the next 7 days of the planner.', inputSchema: { type: 'object', properties: {} } },
  { name: 'suggest_outfits', description: 'Rule-based outfit ideas from owned pieces. Use as a starting point, then apply your own judgment and the style notes.', inputSchema: { type: 'object', properties: { must_item_ids: ids('Pieces every outfit must include'), weather: { type: 'string', enum: WEATHERS }, occasion: { type: 'string', enum: Object.keys(OCCASIONS) }, count: { type: 'number' } } } },
  { name: 'save_look', description: 'Save an outfit as a named look.', inputSchema: { type: 'object', required: ['name', 'item_ids'], properties: { name: str('Look name'), item_ids: ids('Piece ids'), occasion: str('Occasion') } } },
  { name: 'plan_outfit', description: 'Put an outfit on a date in the planner.', inputSchema: { type: 'object', required: ['date', 'item_ids'], properties: { date: str('YYYY-MM-DD'), item_ids: ids('Piece ids'), weather: { type: 'string', enum: WEATHERS }, occasion: str('Occasion') } } },
  { name: 'log_wear', description: 'Record that pieces were worn on a date (defaults to today).', inputSchema: { type: 'object', required: ['item_ids'], properties: { date: str('YYYY-MM-DD'), item_ids: ids('Piece ids'), note: str('Note') } } },
  { name: 'add_piece', description: 'Add a piece to the closet.', inputSchema: { type: 'object', required: ['name'], properties: pieceProps } },
  { name: 'update_piece', description: 'Edit a piece. Only the fields you pass change.', inputSchema: { type: 'object', required: ['id'], properties: { id: str('Piece id'), ...pieceProps } } },
  { name: 'remove_piece', description: 'Remove a piece from the closet. Confirm with the user first.', inputSchema: { type: 'object', required: ['id'], properties: { id: str('Piece id') } } },
  { name: 'set_style_notes', description: 'Replace the style notes.', inputSchema: { type: 'object', required: ['notes'], properties: { notes: str('Full style notes text') } } },
  { name: 'check_purchase', description: 'Before buying: how many outfits a new piece would add and whether similar pieces are already owned.', inputSchema: { type: 'object', required: ['name'], properties: { name: str('What it is'), kind: { type: 'string', enum: KIND_LIST }, color_family: { type: 'string', enum: COLOR_LIST }, price: { type: 'number' } } } },
  { name: 'add_to_wishlist', description: 'Add something to the wishlist.', inputSchema: { type: 'object', required: ['name'], properties: { name: str('What it is'), kind: { type: 'string', enum: KIND_LIST }, color_family: { type: 'string', enum: COLOR_LIST }, url: str('Link'), price: { type: 'number' }, note: str('Note') } } },
];

const brief = (it, counts, last) => ({ id: it.id, piece: describeItem(it), kind: it.kind, type: it.type, color_family: it.colorFamily, size: it.size || undefined, wears: counts[it.id] || 0, last_worn: last[it.id] || undefined, has_photo: !!it.photo, notes: it.notes || undefined });
function names(state, list) { return list.map(id => { const it = state.items.find(i => i.id === id); return it ? describeItem(it) : id; }); }
function checkIds(state, list) { const bad = (list || []).filter(id => !state.items.some(i => i.id === id)); if (bad.length) throw new Error('Unknown piece ids: ' + bad.join(', ') + '. Call get_closet for valid ids.'); }
async function pieceFromArgs(a) {
  const p = {};
  for (const k of ['brand', 'name', 'kind', 'color', 'size', 'price', 'date', 'url', 'notes']) if (a[k] !== undefined) p[k] = a[k];
  if (a.color_family) p.colorFamily = a.color_family;
  if (a.photo_url) { p.photo = await importPhotoUrl(a.photo_url); p.storePhoto = p.photo; p.photoKind = 'store'; }
  return p;
}

async function call(name, a = {}) {
  const { state } = await loadState();
  const { counts, last } = wearCounts(state);
  switch (name) {
    case 'get_closet': {
      let items = state.items;
      if (a.type) items = items.filter(i => i.type === a.type);
      if (a.color_family) items = items.filter(i => i.colorFamily === a.color_family);
      if (a.search) { const q = a.search.toLowerCase(); items = items.filter(i => (i.brand + ' ' + i.name + ' ' + i.color).toLowerCase().includes(q)); }
      return { count: items.length, pieces: items.map(i => brief(i, counts, last)) };
    }
    case 'get_overview': {
      const today = todayISO(); const plan = {};
      for (let d = 0; d < 7; d++) { const k = addDays(today, d); if (state.plan[k]?.itemIds?.length) plan[k] = { outfit: names(state, state.plan[k].itemIds), weather: state.plan[k].weather, occasion: state.plan[k].occasion }; }
      return { stats: closetStats(state), style_notes: state.notes || '(none yet)', saved_looks: state.looks.map(l => ({ id: l.id, name: l.name, outfit: names(state, l.itemIds) })), gaps: findGaps(state, 6), next_7_days: plan, wishlist: state.wishlist };
    }
    case 'suggest_outfits': {
      checkIds(state, a.must_item_ids);
      const outs = generateOutfits(state, { must: a.must_item_ids || [], weather: a.weather, occasion: a.occasion, limit: Math.min(a.count || 5, 12), seed: Date.now() % 100000 });
      return { outfits: outs.map(o => ({ item_ids: o.itemIds, pieces: names(state, o.itemIds) })), style_notes: state.notes || '' };
    }
    case 'save_look': { checkIds(state, a.item_ids); const r = await mutate([{ op: 'look.save', look: { name: a.name, itemIds: a.item_ids, occasion: a.occasion } }]); return { saved: r.results[0].name, pieces: names(r.state, a.item_ids) }; }
    case 'plan_outfit': {
      checkIds(state, a.item_ids);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) throw new Error('date must be YYYY-MM-DD');
      const entry = { itemIds: a.item_ids }; if (a.weather) entry.weather = a.weather; if (a.occasion) entry.occasion = a.occasion;
      await mutate([{ op: 'plan.set', date: a.date, entry }]); return { planned: a.date, pieces: names(state, a.item_ids) };
    }
    case 'log_wear': { checkIds(state, a.item_ids); const r = await mutate([{ op: 'wear.log', date: a.date, itemIds: a.item_ids, note: a.note }]); return { logged: r.results[0].date, pieces: names(state, a.item_ids) }; }
    case 'add_piece': { const r = await mutate([{ op: 'item.add', item: { ...(await pieceFromArgs(a)), source: 'claude' } }]); return { added: brief(r.results[0], {}, {}) }; }
    case 'update_piece': { checkIds(state, [a.id]); const r = await mutate([{ op: 'item.update', id: a.id, patch: await pieceFromArgs(a) }]); return { updated: brief(r.results[0], counts, last) }; }
    case 'remove_piece': { checkIds(state, [a.id]); await mutate([{ op: 'item.remove', id: a.id }]); return { removed: a.id }; }
    case 'set_style_notes': await mutate([{ op: 'notes.set', notes: a.notes }]); return { saved: true };
    case 'check_purchase': { const r = checkPurchase(state, { name: a.name, kind: a.kind, colorFamily: a.color_family, price: a.price }); return { verdict: r.verdict, why: r.why, outfits_it_adds: r.adds, similar_owned: names(state, r.similar), cost_per_outfit: r.costPerOutfit }; }
    case 'add_to_wishlist': { const r = await mutate([{ op: 'wish.add', wish: { name: a.name, kind: a.kind, colorFamily: a.color_family, url: a.url, price: a.price, note: a.note } }]); return { added: r.results[0] }; }
    default: throw new Error('Unknown tool ' + name);
  }
}

async function rpc(msg) {
  const { id, method, params } = msg;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  if (method === 'initialize') return ok({ protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'closet', title: 'Closet', version: '1.0.0' }, instructions: 'Personal closet. Read the closet and style notes before styling. Only suggest pieces that are owned unless asked what to buy. Ask before removing anything.' });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS });
  if (method === 'tools/call') {
    try { const out = await call(params?.name, params?.arguments || {}); return ok({ content: [{ type: 'text', text: JSON.stringify(out) }] }); }
    catch (e) { return ok({ content: [{ type: 'text', text: 'Error: ' + (e?.message || e) }], isError: true }); }
  }
  if (id === undefined) return null; // notification
  return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, mcp-protocol-version, mcp-session-id, authorization, accept');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Allow', 'POST'); res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Use POST' } })); }
  let body;
  try { body = await readBody(req); } catch { res.statusCode = 400; return res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })); }
  const batch = Array.isArray(body);
  const replies = (await Promise.all((batch ? body : [body]).map(rpc))).filter(Boolean);
  if (!replies.length) { res.statusCode = 202; return res.end(); }
  res.statusCode = 200; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(batch ? replies : replies[0]));
}
