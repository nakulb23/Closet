// Shared closet logic. Runs in the browser (UI) and on the server (API + MCP connector).
// No dependencies, no AI: outfit matching is rule-based.

export const KINDS = {
  tee: 'top', polo: 'top', shirt: 'top', henley: 'top',
  sweater: 'layer', hoodie: 'layer', sweatshirt: 'layer', quarterzip: 'layer', cardigan: 'layer',
  jacket: 'outer', coat: 'outer', blazer: 'outer', vest: 'outer',
  jeans: 'bottom', chinos: 'bottom', trousers: 'bottom', shorts: 'bottom', joggers: 'bottom',
  sneakers: 'shoes', boots: 'shoes', loafers: 'shoes', dressshoes: 'shoes', sandals: 'shoes',
  hat: 'accessory', belt: 'accessory', bag: 'accessory', socks: 'accessory', other: 'accessory',
};
export const KIND_LABEL = {
  tee: 'T-shirt', polo: 'Polo', shirt: 'Shirt', henley: 'Henley', sweater: 'Sweater', hoodie: 'Hoodie',
  sweatshirt: 'Sweatshirt', quarterzip: 'Quarter-zip', cardigan: 'Cardigan', jacket: 'Jacket', coat: 'Coat',
  blazer: 'Blazer', vest: 'Vest', jeans: 'Jeans', chinos: 'Chinos', trousers: 'Trousers', shorts: 'Shorts',
  joggers: 'Joggers', sneakers: 'Sneakers', boots: 'Boots', loafers: 'Loafers', dressshoes: 'Dress shoes',
  sandals: 'Sandals', hat: 'Hat', belt: 'Belt', bag: 'Bag', socks: 'Socks', other: 'Other',
};
export const TYPES = ['top', 'layer', 'outer', 'bottom', 'shoes', 'accessory'];
export const TYPE_LABEL = { top: 'Tops', layer: 'Sweaters & hoodies', outer: 'Jackets & coats', bottom: 'Bottoms', shoes: 'Shoes', accessory: 'Accessories' };
export const SLOT_LABEL = { top: 'Top', layer: 'Layer', outer: 'Jacket', bottom: 'Bottom', shoes: 'Shoes', accessory: 'Extra' };

// formality range per kind: 1 casual, 2 smart casual, 3 dressy
const FORMALITY = {
  tee: [1, 2], polo: [1, 3], shirt: [2, 3], henley: [1, 2], sweater: [2, 3], hoodie: [1, 1], sweatshirt: [1, 2],
  quarterzip: [1, 2], cardigan: [2, 3], jacket: [1, 2], coat: [2, 3], blazer: [2, 3], vest: [1, 2],
  jeans: [1, 2], chinos: [1, 3], trousers: [2, 3], shorts: [1, 2], joggers: [1, 1],
  sneakers: [1, 2], boots: [1, 3], loafers: [2, 3], dressshoes: [3, 3], sandals: [1, 1],
  hat: [1, 2], belt: [1, 3], bag: [1, 3], socks: [1, 3], other: [1, 3],
};
export const OCCASIONS = { casual: 1, 'smart casual': 2, dressy: 3, golf: 2, travel: 1 };
export const WEATHERS = ['hot', 'warm', 'mild', 'cool', 'cold'];

export const COLORS = {
  black: '#1f1f1f', white: '#ffffff', cream: '#f1eadb', gray: '#9a9da1', navy: '#1f2a44', blue: '#3f6fb5',
  lightblue: '#a9c7e8', green: '#2f6b4a', olive: '#6b6f3a', brown: '#6b4a32', tan: '#c8ab82', burgundy: '#6e2233',
  red: '#c0392b', pink: '#eab4c2', purple: '#6d4c9f', yellow: '#e7c84b', orange: '#d9772b', multi: 'multi',
};
export const COLOR_LABEL = { lightblue: 'Light blue', multi: 'Multicolor' };
const NEUTRAL = new Set(['black', 'white', 'cream', 'gray', 'navy', 'tan', 'brown', 'olive']);
const CLASH = new Set(['red|pink', 'red|orange', 'red|green', 'red|burgundy', 'purple|orange', 'purple|red', 'green|blue', 'pink|orange', 'yellow|pink', 'burgundy|orange', 'green|purple', 'yellow|purple'].flatMap(p => { const [a, b] = p.split('|'); return [a + '|' + b, b + '|' + a]; }));
const SOFT = new Set(['navy|black', 'black|navy', 'brown|black', 'black|brown', 'olive|green', 'green|olive', 'blue|navy', 'navy|blue']);

const COLOR_WORDS = [
  ['multi', /multi|stripe|plaid|print|pattern|camo|tie.?dye|colou?rblock/],
  ['navy', /navy|midnight|trnv|ink\b|deep navy/],
  ['lightblue', /light blue|sky|chambray|powder blue|pale blue/],
  ['blue', /blue|indigo|denim|cobalt|royal|rinse wash|teal/],
  ['black', /black|onyx|jet|eclipse|shok|blk/],
  ['cream', /cream|ivory|off.?white|ecru|oat|natural|bone|sail/],
  ['white', /white|wht/],
  ['gray', /gr[ae]y|charcoal|heather|slate|graphite|ash|silver|armg|stone gr/],
  ['olive', /olive|army|moss|sage/],
  ['green', /green|forest|pine|emerald|hunter/],
  ['burgundy', /burgundy|maroon|wine|mahogany|plum|oxblood|merlot/],
  ['tan', /tan\b|khaki|beige|camel|sand|stone|wheat|taupe/],
  ['brown', /brown|chocolate|coffee|espresso|cognac|walnut|rust|tobacco/],
  ['red', /red\b|crimson|scarlet/], ['pink', /pink|rose|blush/], ['purple', /purple|violet|lavender/],
  ['yellow', /yellow|mustard|gold/], ['orange', /orange|coral/],
];
export function colorFamily(text) {
  const t = String(text || '').toLowerCase();
  for (const [fam, re] of COLOR_WORDS) if (re.test(t)) return fam;
  return 'gray';
}
const KIND_WORDS = [
  ['quarterzip', /quarter.?zip|1\/4.?zip|half.?zip|windshirt/], ['hoodie', /hoodie|hooded/], ['polo', /polo/],
  ['blazer', /blazer|sport coat|suit jacket/], ['vest', /vest|gilet/], ['coat', /coat|parka|puffer/],
  ['jacket', /jacket|anorak|blouson|shacket|overshirt|windbreaker/], ['cardigan', /cardigan/],
  ['sweatshirt', /sweatshirt|crewneck|crew neck|pullover/], ['sweater', /sweater|knit|cashmere|merino/], ['henley', /henley/],
  ['tee', /\btee\b|t-shirt|tshirt|\bt\b|airism/], ['jeans', /jean|denim/], ['shorts', /short\b|shorts/],
  ['joggers', /jogger|sweatpant/], ['chinos', /chino|khaki|travel pant|commuter/], ['trousers', /trouser|pant|slack/],
  ['shirt', /shirt|oxford|button.?down|flannel/],
  ['boots', /boot/], ['loafers', /loafer|moccasin/], ['sandals', /sandal|slide|birkenstock|arizona/],
  ['dressshoes', /derby|dress shoe/],
  ['sneakers', /sneaker|shoe|jordan|dunk|air max|air force|cloud|trainer|runner|550|9060/],
  ['hat', /hat|cap\b|beanie/], ['belt', /belt/], ['bag', /bag|backpack|tote/], ['socks', /sock/], ['jacket', /fleece|shell/],
];
export function kindFromName(text) {
  const t = String(text || '').toLowerCase();
  for (const [k, re] of KIND_WORDS) if (re.test(t)) return k;
  return 'other';
}

export const uid = (p = 'i') => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const todayISO = () => new Date().toISOString().slice(0, 10);

export function emptyState() {
  return { v: 1, rev: 0, items: [], looks: [], plan: {}, wearLog: [], trips: [], wishlist: [], notes: '', updatedAt: null };
}
export function normalizeState(s) {
  const e = emptyState();
  const out = { ...e, ...(s || {}) };
  for (const k of ['items', 'looks', 'wearLog', 'trips', 'wishlist']) if (!Array.isArray(out[k])) out[k] = [];
  if (!out.plan || typeof out.plan !== 'object') out.plan = {};
  out.items = out.items.map(normalizeItem);
  return out;
}
export function normalizeItem(it) {
  const name = String(it.name || '').trim();
  const kind = KINDS[it.kind] ? it.kind : kindFromName(name);
  return {
    id: it.id || uid('i'), brand: String(it.brand || '').trim(), name, kind, type: KINDS[kind],
    color: String(it.color || '').trim(), colorFamily: COLORS[it.colorFamily] ? it.colorFamily : colorFamily(it.color || name),
    size: String(it.size || '').trim(), price: it.price === '' || it.price == null ? null : Number(it.price) || null,
    date: it.date || null, photo: it.photo || null, storePhoto: it.storePhoto || null, photoKind: it.photoKind || null,
    url: it.url || null, notes: it.notes || '', tags: Array.isArray(it.tags) ? it.tags : [],
    baseWears: Number(it.baseWears) || 0, source: it.source || 'manual', addedAt: it.addedAt || new Date().toISOString(),
  };
}

// ---------- reducer: every change to the closet goes through here ----------
export function applyOp(state, op) {
  const s = { ...state };
  const byId = (arr, id) => arr.findIndex(x => x.id === id);
  let result = null;
  switch (op.op) {
    case 'item.add': { const it = normalizeItem(op.item || {}); s.items = [...s.items, it]; result = it; break; }
    case 'item.addMany': { const its = (op.items || []).map(normalizeItem); s.items = [...s.items, ...its]; result = its.map(i => i.id); break; }
    case 'item.update': {
      const i = byId(s.items, op.id); if (i < 0) throw new Error('No piece with id ' + op.id);
      const merged = normalizeItem({ ...s.items[i], ...op.patch, id: op.id });
      if (op.patch && ('color' in op.patch) && !('colorFamily' in op.patch)) merged.colorFamily = colorFamily(merged.color || merged.name);
      s.items = s.items.map((x, j) => (j === i ? merged : x)); result = merged; break;
    }
    case 'item.remove': {
      s.items = s.items.filter(x => x.id !== op.id);
      s.looks = s.looks.map(l => ({ ...l, itemIds: l.itemIds.filter(x => x !== op.id) })).filter(l => l.itemIds.length > 1);
      s.plan = Object.fromEntries(Object.entries(s.plan).map(([d, p]) => [d, { ...p, itemIds: (p.itemIds || []).filter(x => x !== op.id) }]));
      break;
    }
    case 'look.save': {
      const look = { id: op.look.id || uid('l'), name: op.look.name || 'Saved look', itemIds: [...new Set(op.look.itemIds || [])], occasion: op.look.occasion || '', createdAt: op.look.createdAt || new Date().toISOString() };
      const i = byId(s.looks, look.id); s.looks = i < 0 ? [...s.looks, look] : s.looks.map((x, j) => (j === i ? look : x)); result = look; break;
    }
    case 'look.remove': s.looks = s.looks.filter(x => x.id !== op.id); break;
    case 'plan.set': { s.plan = { ...s.plan, [op.date]: { ...(s.plan[op.date] || {}), ...op.entry } }; result = s.plan[op.date]; break; }
    case 'plan.setMany': { s.plan = { ...s.plan }; for (const [d, e] of Object.entries(op.entries || {})) s.plan[d] = { ...(s.plan[d] || {}), ...e }; break; }
    case 'plan.clear': { s.plan = { ...s.plan }; delete s.plan[op.date]; break; }
    case 'wear.log': {
      const entry = { id: uid('w'), date: op.date || todayISO(), itemIds: [...new Set(op.itemIds || [])], note: op.note || '' };
      if (!entry.itemIds.length) throw new Error('Nothing to log');
      s.wearLog = [...s.wearLog, entry]; result = entry; break;
    }
    case 'wear.remove': s.wearLog = s.wearLog.filter(x => x.id !== op.id); break;
    case 'trip.save': {
      const t = { id: op.trip.id || uid('t'), name: op.trip.name || 'Trip', start: op.trip.start, end: op.trip.end, weather: op.trip.weather || 'mild', occasion: op.trip.occasion || 'casual', days: op.trip.days || [], packing: op.trip.packing || [], extras: op.trip.extras || [] };
      const i = byId(s.trips, t.id); s.trips = i < 0 ? [...s.trips, t] : s.trips.map((x, j) => (j === i ? t : x)); result = t; break;
    }
    case 'trip.remove': s.trips = s.trips.filter(x => x.id !== op.id); break;
    case 'notes.set': s.notes = String(op.notes || ''); break;
    case 'wish.add': { const w = { id: uid('x'), name: op.wish.name || '', kind: KINDS[op.wish.kind] ? op.wish.kind : kindFromName(op.wish.name), colorFamily: COLORS[op.wish.colorFamily] ? op.wish.colorFamily : colorFamily(op.wish.color || op.wish.name), url: op.wish.url || '', price: Number(op.wish.price) || null, note: op.wish.note || '', addedAt: new Date().toISOString() }; s.wishlist = [...s.wishlist, w]; result = w; break; }
    case 'wish.remove': s.wishlist = s.wishlist.filter(x => x.id !== op.id); break;
    case 'state.replace': { const n = normalizeState(op.state); n.rev = s.rev; return { state: n, result: { items: n.items.length } }; }
    default: throw new Error('Unknown change: ' + op.op);
  }
  return { state: s, result };
}

// ---------- wear counts ----------
export function wearCounts(state) {
  const c = {}; const last = {};
  for (const it of state.items) c[it.id] = it.baseWears || 0;
  for (const w of state.wearLog) for (const id of w.itemIds) { c[id] = (c[id] || 0) + 1; if (!last[id] || w.date > last[id]) last[id] = w.date; }
  return { counts: c, last };
}

// ---------- matching ----------
function fRange(it) { return FORMALITY[it.kind] || [1, 3]; }
function pairColor(a, b) {
  const x = a.colorFamily, y = b.colorFamily;
  if (x === 'multi' && y === 'multi') return -3;
  if (x === 'multi' || y === 'multi') return NEUTRAL.has(x === 'multi' ? y : x) ? 1 : -2;
  if (CLASH.has(x + '|' + y)) return -3;
  if (x === y) return NEUTRAL.has(x) ? 0 : -1;
  if (SOFT.has(x + '|' + y)) return 0;
  if (NEUTRAL.has(x) || NEUTRAL.has(y)) return 2;
  return 1;
}
// Do two pieces work in the same outfit?
export function compatible(a, b) {
  if (a.id && a.id === b.id) return false;
  if (a.type === b.type && a.type !== 'accessory') return false;
  const [al, ah] = fRange(a), [bl, bh] = fRange(b);
  if (Math.max(al, bl) > Math.min(ah, bh)) return false;
  if (pairColor(a, b) <= -2) return false;
  const tb = (a.type === 'top' && b.type === 'bottom') || (a.type === 'bottom' && b.type === 'top');
  if (tb && a.colorFamily === b.colorFamily && a.colorFamily !== 'black') return false;
  if ((a.kind === 'shorts' && ['coat', 'blazer', 'boots'].includes(b.kind)) || (b.kind === 'shorts' && ['coat', 'blazer', 'boots'].includes(a.kind))) return false;
  if ((a.kind === 'hoodie' && b.kind === 'blazer') || (b.kind === 'hoodie' && a.kind === 'blazer')) return false;
  return true;
}
export function outfitValid(items, { occasion, weather } = {}) {
  let lo = 1, hi = 3;
  for (const it of items) { const [l, h] = fRange(it); lo = Math.max(lo, l); hi = Math.min(hi, h); }
  if (lo > hi) return false;
  if (occasion && OCCASIONS[occasion]) { const lvl = OCCASIONS[occasion]; if (lvl < lo || lvl > hi) return false; }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (!compatible(items[i], items[j])) return false;
  const fams = new Set(items.filter(i => i.type !== 'accessory').map(i => i.colorFamily).filter(f => !NEUTRAL.has(f)));
  if (fams.size > 2) return false;
  if (weather) {
    const kinds = items.map(i => i.kind), types = new Set(items.map(i => i.type));
    if ((weather === 'cold' || weather === 'cool') && (kinds.includes('shorts') || kinds.includes('sandals'))) return false;
    if (weather === 'hot' && (types.has('outer') || types.has('layer'))) return false;
    if (weather === 'warm' && types.has('outer') && types.has('layer')) return false;
    if (weather === 'hot' && kinds.includes('boots')) return false;
    if (weather === 'cold' && !types.has('outer')) return false;
    if (weather === 'cool' && !types.has('outer') && !types.has('layer')) return false;
  }
  return true;
}
export function outfitScore(items) {
  let s = 0;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) s += pairColor(items[i], items[j]);
  return s / Math.max(1, items.length);
}
// Given what is already picked, which other pieces still work? (drives the Outfits builder)
export function narrow(state, pickedIds, opts = {}) {
  const picked = pickedIds.map(id => state.items.find(i => i.id === id)).filter(Boolean);
  const takenTypes = new Set(picked.filter(p => p.type !== 'accessory').map(p => p.type));
  const ok = {};
  for (const it of state.items) {
    if (pickedIds.includes(it.id)) continue;
    if (takenTypes.has(it.type)) { ok[it.id] = false; continue; }
    ok[it.id] = outfitValid([...picked, it], { occasion: opts.occasion });
  }
  return ok;
}

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }

// Build complete outfits. must: item ids that have to be in every outfit.
export function generateOutfits(state, opts = {}) {
  const { must = [], weather, occasion, limit = 20, seed = 1, avoid = [] } = opts;
  const rnd = seeded(seed * 7919 + 13);
  const { counts } = wearCounts(state);
  const avoidSet = new Set(avoid);
  const mustItems = must.map(id => state.items.find(i => i.id === id)).filter(Boolean);
  const by = t => { const m = mustItems.filter(i => i.type === t); return m.length ? m : state.items.filter(i => i.type === t); };
  const tops = by('top'), bottoms = by('bottom'), shoes = by('shoes');
  const layers = by('layer'), outers = by('outer');
  const mustLayer = mustItems.some(i => i.type === 'layer'), mustOuter = mustItems.some(i => i.type === 'outer');
  const out = [];
  for (const t of tops) for (const b of bottoms) {
    if (!compatible(t, b)) continue;
    for (const sh of shoes) {
      if (!compatible(t, sh) || !compatible(b, sh)) continue;
      const base = [t, b, sh];
      const variants = [];
      const tryAdd = extra => { const full = [...base, ...extra]; if (outfitValid(full, { occasion, weather })) variants.push(full); };
      const wantLayer = mustLayer || weather === 'cool' || weather === 'cold' || weather === 'mild';
      const wantOuter = mustOuter || weather === 'cold' || weather === 'cool';
      if (!mustLayer && !mustOuter) tryAdd([]);
      const pick = (arr) => arr.filter(x => base.every(y => compatible(x, y))).sort((x, y) => (pairSum(y, base) + rnd()) - (pairSum(x, base) + rnd())).slice(0, 2);
      const ls = wantLayer ? pick(layers) : [], os = wantOuter ? pick(outers) : [];
      if (!mustOuter) for (const l of ls) tryAdd([l]);
      if (!mustLayer) for (const o of os) tryAdd([o]);
      for (const l of ls) for (const o of os) tryAdd([l, o]);
      if (!variants.length) continue;
      variants.sort((x, y) => scoreFull(y) - scoreFull(x));
      const best = variants[0];
      out.push({ items: best, score: scoreFull(best) });
    }
  }
  function pairSum(x, base) { return base.reduce((a, y) => a + pairColor(x, y), 0); }
  function scoreFull(items) {
    let s = outfitScore(items) * 2;
    for (const it of items) { s -= Math.min(counts[it.id] || 0, 10) * 0.05; if (avoidSet.has(it.id)) s -= 1.2; }
    return s + rnd() * 1.5;
  }
  out.sort((a, b) => b.score - a.score);
  // variety: do not let one top or bottom dominate
  const used = {}, res = [];
  for (const o of out) {
    const k1 = o.items[0].id, k2 = o.items[1].id;
    const cap = must.length ? 6 : 2;
    if ((used[k1] || 0) >= cap || (used[k2] || 0) >= cap + 1) continue;
    used[k1] = (used[k1] || 0) + 1; used[k2] = (used[k2] || 0) + 1;
    res.push({ itemIds: orderIds(o.items), score: Math.round(o.score * 100) / 100 });
    if (res.length >= limit) break;
  }
  return res;
}
const ORDER = { outer: 0, layer: 1, top: 2, bottom: 3, shoes: 4, accessory: 5 };
function orderIds(items) { return [...items].sort((a, b) => ORDER[a.type] - ORDER[b.type]).map(i => i.id); }

// How many top+bottom+shoes outfits can the closet make (optionally containing one extra piece)?
export function countOutfits(items, withPiece) {
  const all = withPiece ? [...items, withPiece] : items;
  const T = all.filter(i => i.type === 'top'), B = all.filter(i => i.type === 'bottom'), S = all.filter(i => i.type === 'shoes');
  let n = 0;
  const has = (arr) => !withPiece || arr.includes(withPiece);
  for (const t of T) for (const b of B) { if (!compatible(t, b)) continue; for (const s of S) {
    if (!compatible(t, s) || !compatible(b, s)) continue;
    const base = [t, b, s];
    if (withPiece) {
      if (['top', 'bottom', 'shoes'].includes(withPiece.type)) { if (!has(base)) continue; }
      else if (!base.every(x => compatible(withPiece, x))) continue;
    }
    if (outfitValid(withPiece && !base.includes(withPiece) ? [...base, withPiece] : base)) n++;
  } }
  return n;
}

const STAPLES = [
  ['White T-shirt', 'tee', 'white'], ['Black T-shirt', 'tee', 'black'], ['Gray T-shirt', 'tee', 'gray'], ['Navy polo', 'polo', 'navy'],
  ['White oxford shirt', 'shirt', 'white'], ['Light blue oxford shirt', 'shirt', 'lightblue'], ['Gray crewneck sweater', 'sweater', 'gray'],
  ['Navy sweater', 'sweater', 'navy'], ['Cream sweater', 'sweater', 'cream'], ['Navy blazer', 'blazer', 'navy'],
  ['Olive field jacket', 'jacket', 'olive'], ['Denim jacket', 'jacket', 'blue'], ['Tan overcoat', 'coat', 'tan'], ['Navy coat', 'coat', 'navy'],
  ['Dark indigo jeans', 'jeans', 'blue'], ['Black jeans', 'jeans', 'black'], ['Khaki chinos', 'chinos', 'tan'], ['Navy chinos', 'chinos', 'navy'],
  ['Olive chinos', 'chinos', 'olive'], ['Gray trousers', 'trousers', 'gray'], ['Navy shorts', 'shorts', 'navy'], ['Khaki shorts', 'shorts', 'tan'],
  ['White sneakers', 'sneakers', 'white'], ['Brown boots', 'boots', 'brown'], ['Brown loafers', 'loafers', 'brown'], ['Black dress shoes', 'dressshoes', 'black'],
];
const SIMILAR_KIND = { tee: ['tee', 'henley'], shirt: ['shirt'], polo: ['polo'], sweater: ['sweater', 'cardigan'], jacket: ['jacket', 'vest'], coat: ['coat'], blazer: ['blazer'], jeans: ['jeans'], chinos: ['chinos', 'trousers'], trousers: ['trousers', 'chinos'], shorts: ['shorts'], sneakers: ['sneakers'], boots: ['boots'], loafers: ['loafers'], dressshoes: ['dressshoes'] };
export function similarOwned(state, piece) {
  const kinds = SIMILAR_KIND[piece.kind] || [piece.kind];
  return state.items.filter(i => kinds.includes(i.kind) && i.colorFamily === piece.colorFamily);
}
export function checkPurchase(state, input) {
  const kind = KINDS[input.kind] ? input.kind : kindFromName(input.name);
  const piece = { id: '__candidate', name: input.name || '', kind, type: KINDS[kind], colorFamily: COLORS[input.colorFamily] ? input.colorFamily : colorFamily(input.color || input.name) };
  const adds = countOutfits(state.items, piece);
  const similar = similarOwned(state, piece);
  const total = countOutfits(state.items);
  let verdict = 'Good add', why = `Works in ${adds} outfits with what you own.`;
  if (similar.length >= 2) { verdict = 'Skip'; why = `You already own ${similar.length} similar pieces.`; }
  else if (adds === 0) { verdict = 'Skip'; why = 'It does not combine with anything you own yet.'; }
  else if (similar.length === 1) { verdict = 'Maybe'; why = `You own one similar piece (${similar[0].brand} ${similar[0].name}).`; }
  else if (adds < 4) { verdict = 'Maybe'; why = `Only works in ${adds} outfits.`; }
  const price = Number(input.price) || null;
  return { piece, adds, total, similar: similar.map(i => i.id), verdict, why, costPerOutfit: price && adds ? Math.round((price / adds) * 100) / 100 : null };
}
export function findGaps(state, limit = 8) {
  const gaps = [];
  for (const [name, kind, fam] of STAPLES) {
    const piece = { id: '__gap', name, kind, type: KINDS[kind], colorFamily: fam };
    if (similarOwned(state, piece).length) continue;
    const base = ['top', 'bottom', 'shoes'].includes(KINDS[kind]);
    gaps.push({ name, kind, colorFamily: fam, type: KINDS[kind], adds: countOutfits(state.items, piece), mode: base ? 'new' : 'layers' });
  }
  const w = g => g.adds * (g.mode === 'new' ? 1 : 0.4);
  gaps.sort((a, b) => w(b) - w(a));
  const per = {}; const out = [];
  for (const g of gaps) { if ((per[g.type] || 0) >= 3) continue; per[g.type] = (per[g.type] || 0) + 1; out.push(g); if (out.length >= limit) break; }
  return out;
}
export function closetStats(state) {
  const byType = {}, byColor = {};
  for (const it of state.items) { byType[it.type] = (byType[it.type] || 0) + 1; byColor[it.colorFamily] = (byColor[it.colorFamily] || 0) + 1; }
  const { counts } = wearCounts(state);
  const spend = state.items.reduce((a, i) => a + (i.price || 0), 0);
  const notes = [];
  const t = byType.top || 0, b = byType.bottom || 0, sh = byType.shoes || 0;
  if (t && b && t / b > 4) notes.push(`You have ${t} tops for ${b} bottoms. Another pair of bottoms stretches every top further.`);
  if (sh < 3 && state.items.length > 8) notes.push(`Only ${sh} pairs of shoes. Shoes limit how many outfits you can make.`);
  if (!state.items.some(i => fRange(i)[0] >= 2 && i.type === 'shoes')) notes.push('No dressier shoes (boots, loafers or dress shoes) for smart or dressy outfits.');
  if (!state.items.some(i => i.kind === 'blazer')) notes.push('No blazer for dressy occasions.');
  const never = state.items.filter(i => !(counts[i.id] > 0)).length;
  return { total: state.items.length, byType, byColor, spend: Math.round(spend), outfits: countOutfits(state.items), neverWorn: never, notes };
}

// ---------- planner ----------
export function addDays(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function weekStart(iso) { const d = new Date(iso + 'T12:00:00Z'); const wd = (d.getUTCDay() + 6) % 7; return addDays(iso, -wd); }
export function fillWeek(state, start, { onlyEmpty = true, seed = 1 } = {}) {
  const entries = {}; const usedTop = new Set(), usedBottom = {};
  const recent = state.wearLog.filter(w => w.date >= addDays(start, -7)).flatMap(w => w.itemIds);
  for (let d = 0; d < 7; d++) {
    const date = addDays(start, d); const cur = state.plan[date] || {};
    if (onlyEmpty && cur.itemIds && cur.itemIds.length) { cur.itemIds.forEach(id => usedTop.add(id)); continue; }
    const weather = cur.weather || 'mild', occasion = cur.occasion || (d >= 5 ? 'casual' : 'smart casual');
    const avoid = [...usedTop, ...recent, ...Object.keys(usedBottom).filter(k => usedBottom[k] >= 2)];
    let opts = generateOutfits(state, { weather, occasion, limit: 12, seed: seed + d * 31, avoid });
    if (!opts.length) opts = generateOutfits(state, { weather, limit: 12, seed: seed + d * 31, avoid });
    if (!opts.length) opts = generateOutfits(state, { limit: 12, seed: seed + d * 31, avoid });
    const pick = opts.find(o => !o.itemIds.some(id => usedTop.has(id) && state.items.find(i => i.id === id)?.type === 'top')) || opts[0];
    if (!pick) continue;
    for (const id of pick.itemIds) { const it = state.items.find(i => i.id === id); if (it.type === 'top' || it.type === 'layer') usedTop.add(id); if (it.type === 'bottom') usedBottom[id] = (usedBottom[id] || 0) + 1; }
    entries[date] = { itemIds: pick.itemIds, weather, occasion };
  }
  return entries;
}
export function planTrip(state, trip, seed = 1) {
  const n = Math.max(1, Math.round((new Date(trip.end) - new Date(trip.start)) / 86400000) + 1);
  const days = []; const packed = new Set(); const usedTops = new Set();
  let core = null; // reuse shoes and bottoms to pack light
  for (let d = 0; d < Math.min(n, 21); d++) {
    const must = []; if (core && d % 3 !== 0) must.push(core.bottom); if (core) must.push(core.shoes);
    let opts = generateOutfits(state, { must, weather: trip.weather, occasion: trip.occasion, limit: 15, seed: seed + d * 17, avoid: [...usedTops] });
    if (!opts.length) opts = generateOutfits(state, { weather: trip.weather, limit: 15, seed: seed + d * 17, avoid: [...usedTops] });
    if (!opts.length) opts = generateOutfits(state, { limit: 15, seed: seed + d * 17 });
    const pick = opts.find(o => !o.itemIds.some(id => usedTops.has(id))) || opts[0];
    if (!pick) break;
    const its = pick.itemIds.map(id => state.items.find(i => i.id === id));
    core = { bottom: its.find(i => i.type === 'bottom').id, shoes: (core && core.shoes) || its.find(i => i.type === 'shoes').id };
    its.filter(i => i.type === 'top').forEach(i => usedTops.add(i.id));
    pick.itemIds.forEach(id => packed.add(id));
    days.push({ date: addDays(trip.start, d), itemIds: pick.itemIds });
  }
  const extras = [`Underwear × ${n + 1}`, `Socks × ${n + 1}`, 'Sleepwear', 'Toiletries', 'Chargers'];
  if (trip.weather === 'cold') extras.push('Gloves and beanie'); if (trip.weather === 'hot') extras.push('Sunglasses and sunscreen');
  return { days, packing: [...packed].map(id => ({ itemId: id, packed: false })), extras: extras.map(t => ({ text: t, packed: false })) };
}

export function describeItem(it) { return [it.brand, it.name, it.color && `(${it.color})`].filter(Boolean).join(' '); }
export function claudePrompt(state, request) {
  return `Use my Closet connector. ${request || 'Style me an outfit for today from pieces I own.'} Read my closet and style notes first, show me 3 options using only pieces I own, and save the one I pick as a look.`;
}
