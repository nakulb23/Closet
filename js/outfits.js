import { app, L, $, $$, esc, icons, pieceCard, collage, sheet, closeSheet, commit, go, toast, item, photoSrc, options, cap, localToday, fmtDate } from './core.js';

const SLOTS = ['outer', 'layer', 'top', 'bottom', 'shoes'];
const TRAY_ORDER = ['top', 'bottom', 'shoes', 'layer', 'outer', 'accessory'];

export function styleInClaude(seedText) {
  const body = sheet('Style me in Claude', `
    <p class="mute" style="margin-top:0">Claude opens with your request typed in and styles you from the pieces in this closet. It needs the Closet connection set up once (Manage → Claude connection).</p>
    <label class="field"><span>What do you need?</span><textarea class="input" id="ask" style="min-height:96px">${esc(seedText || 'Style me for dinner on Saturday. It will be cool out.')}</textarea></label>
    <div class="row" style="margin-top:14px"><button class="btn primary grow" id="goClaude">${icons.spark} Open Claude</button></div>`);
  $('#goClaude', body).onclick = () => { window.open('https://claude.ai/new?q=' + encodeURIComponent(L.claudePrompt(app.state, $('#ask', body).value.trim())), '_blank', 'noopener'); closeSheet(); };
}

export function planSheet(itemIds, presetDate) {
  const body = sheet('Plan this outfit', `
    <label class="field"><span>Which day?</span><input class="input" type="date" id="pd" value="${presetDate || localToday()}"></label>
    <div class="row" style="margin-top:14px"><button class="btn primary grow" id="ok">Add to planner</button></div>`);
  $('#ok', body).onclick = () => { const d = $('#pd', body).value; if (!d) return; closeSheet(); commit({ op: 'plan.set', date: d, entry: { itemIds } }, 'Planned for ' + fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' })); app.ui.outfits.planDate = null; };
}

export function outfitsView(view) {
  const ui = app.ui.outfits, st = app.state;
  ui.picked = ui.picked.filter(id => item(id));
  const head = `<div class="head"><div><h1>Outfits</h1><p>Put pieces together and keep the looks you like.</p></div><button class="btn coral" id="claude">${icons.spark} Style me in Claude</button></div>
    <div class="seg" id="seg">${[['build', 'Build'], ['ideas', 'Ideas'], ['saved', `Saved${st.looks.length ? ' · ' + st.looks.length : ''}`]].map(([k, l]) => `<button class="${ui.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>`;
  if (!st.items.length) { view.innerHTML = head + `<div class="empty" style="margin-top:16px"><b>No pieces yet</b>Add clothes in Manage, then come back to build outfits.<br><br><button class="btn primary" id="toAdd">Add a piece</button></div>`; view.onclick = (e) => { if (e.target.closest('#toAdd')) go('manage', { mode: 'add' }); if (e.target.closest('#claude')) styleInClaude(); }; return; }
  let cleanup = null;
  if (ui.mode === 'build') view.innerHTML = head + buildHtml(ui, st);
  if (ui.mode === 'ideas') { view.innerHTML = head + ideasHtml(ui, st); cleanup = mountDeck(view, ui); }
  if (ui.mode === 'saved') view.innerHTML = head + savedHtml(st);

  view.onclick = (e) => {
    const q = (s) => e.target.closest(s);
    if (q('#claude')) return styleInClaude(ui.picked.length ? `Style an outfit around my ${ui.picked.map(id => L.describeItem(item(id))).join(' and ')}.` : '');
    const m = q('[data-mode]'); if (m) { ui.mode = m.dataset.mode; return app.render(); }
    // builder
    const rm = q('[data-rm]'); if (rm) { ui.picked = ui.picked.filter(x => x !== rm.dataset.rm); return app.render(); }
    const cy = q('[data-cyc]'); if (cy) { cycle(ui, st, cy.dataset.cyc, Number(cy.dataset.dir)); return app.render(); }
    const pk = q('[data-act="pick"]'); if (pk) { togglePick(ui, pk.dataset.id); return app.render(); }
    if (q('#shuffle')) { shuffleRest(ui, st); return app.render(); }
    if (q('#clearB')) { ui.picked = []; return app.render(); }
    if (q('#saveB')) return saveLook(ui.picked);
    if (q('#planB')) return planSheet(ui.picked, ui.planDate);
    if (q('#woreB')) return commit({ op: 'wear.log', date: localToday(), itemIds: ui.picked }, 'Logged for today');
    // saved
    const lk = q('[data-look]'); if (lk) return lookSheet(lk.dataset.look);
    if (q('#reshuffle')) { ui.seed++; ui.deck = null; return app.render(); }
  };
  view.onchange = (e) => {
    if (e.target.id === 'occ') { ui.occasion = e.target.value; ui.deck = null; app.render(); }
    if (e.target.id === 'wx') { ui.weather = e.target.value; ui.deck = null; app.render(); }
  };
  return cleanup;
}

// ----- builder -----
function candidates(ui, st, type) {
  const others = ui.picked.map(item).filter(i => i && i.type !== type);
  return st.items.filter(i => i.type === type && L.outfitValid([...others, i], { occasion: ui.occasion || undefined }));
}
function togglePick(ui, id) {
  const it = item(id); if (!it) return;
  if (ui.picked.includes(id)) { ui.picked = ui.picked.filter(x => x !== id); return; }
  if (it.type !== 'accessory') ui.picked = ui.picked.filter(x => item(x).type !== it.type);
  ui.picked = [...ui.picked, id];
}
function cycle(ui, st, type, dir) {
  const cur = ui.picked.find(id => item(id).type === type); const c = candidates(ui, st, type); if (!c.length) return;
  const i = c.findIndex(x => x.id === cur); const next = c[(i + dir + c.length) % c.length];
  ui.picked = [...ui.picked.filter(id => item(id).type !== type), next.id];
}
function shuffleRest(ui, st) {
  ui.seed++;
  const must = ui.picked.filter(id => item(id).type !== 'accessory');
  const out = L.generateOutfits(st, { must, occasion: ui.occasion || undefined, weather: ui.weather || undefined, seed: ui.seed, limit: 1 });
  if (!out.length) return toast('Nothing you own completes this outfit. Remove a piece and try again.', true);
  ui.picked = [...out[0].itemIds, ...ui.picked.filter(id => item(id).type === 'accessory')];
}
function isComplete(ids) { const t = new Set(ids.map(id => item(id)?.type)); return t.has('top') && t.has('bottom') && t.has('shoes'); }
function saveLook(ids) {
  const body = sheet('Save this look', `<label class="field"><span>Name</span><input class="input" id="ln" value="Look ${app.state.looks.length + 1}"></label><div class="row" style="margin-top:14px"><button class="btn primary grow" id="ok">Save look</button></div>`);
  $('#ln', body).select();
  $('#ok', body).onclick = () => { const name = $('#ln', body).value.trim() || 'Saved look'; closeSheet(); commit({ op: 'look.save', look: { name, itemIds: ids } }, 'Look saved'); };
}
function buildHtml(ui, st) {
  const picked = ui.picked.map(item);
  const done = isComplete(ui.picked);
  const slot = (type) => {
    const it = picked.find(p => p.type === type);
    if (!it) return `<div class="slot"><span>${L.SLOT_LABEL[type]}${type === 'outer' || type === 'layer' ? '<br><span class="small">optional</span>' : ''}</span></div>`;
    const n = candidates(ui, st, type).length;
    return `<div class="slot full">${photoSrc(it) ? `<img src="${photoSrc(it)}" alt="${esc(L.describeItem(it))}">` : `<span style="padding:4px">${esc(it.name)}</span>`}
      <button class="x" data-rm="${it.id}" aria-label="Remove ${esc(it.name)}">×</button>
      ${n > 1 ? `<button class="cyc l" data-cyc="${type}" data-dir="-1" aria-label="Previous ${L.SLOT_LABEL[type]}">‹</button><button class="cyc r" data-cyc="${type}" data-dir="1" aria-label="Next ${L.SLOT_LABEL[type]}">›</button>` : ''}
      <span class="lbl">${L.SLOT_LABEL[type]}</span></div>`;
  };
  const trays = TRAY_ORDER.filter(t => st.items.some(i => i.type === t)).map(type => {
    const all = st.items.filter(i => i.type === type), ok = candidates(ui, st, type), okIds = new Set(ok.map(i => i.id));
    const mine = ui.picked.filter(id => item(id).type === type);
    const show = [...all.filter(i => mine.includes(i.id)), ...ok.filter(i => !mine.includes(i.id))];
    const narrowed = ui.picked.length && ok.length < all.length;
    return `<div class="trayhead"><h3>${L.TYPE_LABEL[type]}</h3><span class="small mute">${narrowed ? `${ok.length} of ${all.length} still work` : `${all.length}`}</span></div>
      ${show.length ? `<div class="tray">${show.map(i => pieceCard(i, { act: 'pick', cls: mine.includes(i.id) ? 'picked' : '' })).join('')}</div>` : `<div class="empty" style="padding:16px">Nothing here works with your picks.</div>`}`;
  }).join('');
  return `
    <div class="card" style="margin-top:14px">
      <div class="row" style="justify-content:space-between;margin-bottom:10px">
        <b>${ui.picked.length ? (done ? 'Your outfit' : 'Keep going: add ' + ['top', 'bottom', 'shoes'].filter(t => !picked.some(p => p.type === t)).map(t => 'a ' + L.SLOT_LABEL[t].toLowerCase()).join(', ').replace('a shoes', 'shoes')) : 'Tap any piece below to start'}</b>
        <select class="mini" id="occ" aria-label="Occasion"><option value="">Any occasion</option>${options(Object.keys(L.OCCASIONS), ui.occasion, cap)}</select>
      </div>
      <div class="board">${SLOTS.map(slot).join('')}</div>
      <div class="row" style="margin-top:12px">
        <button class="btn soft" id="shuffle">${icons.shuffle} ${ui.picked.length ? 'Fill in the rest' : 'Surprise me'}</button>
        <button class="btn primary" id="saveB" ${done ? '' : 'disabled'}>Save look</button>
        <button class="btn" id="planB" ${done ? '' : 'disabled'}>Plan it</button>
        <button class="btn" id="woreB" ${done ? '' : 'disabled'}>Wore today</button>
        ${ui.picked.length ? `<button class="btn ghost" id="clearB">Clear</button>` : ''}
      </div>
      ${ui.planDate ? `<p class="small mute" style="margin:10px 0 0">Building for ${fmtDate(ui.planDate, { weekday: 'long', month: 'short', day: 'numeric' })}. Tap “Plan it” when ready.</p>` : ''}
    </div>
    ${ui.picked.length ? `<p class="small mute" style="margin:12px 2px 0">Each pick narrows the rest to pieces that still work with it. Use ‹ › on a slot to swap.</p>` : ''}
    ${trays}`;
}

// ----- ideas (swipe) -----
function ideasHtml(ui, st) {
  if (!ui.deck) ui.deck = L.generateOutfits(st, { weather: ui.weather || undefined, occasion: ui.occasion || undefined, seed: ui.seed, limit: 24 });
  const d = ui.deck;
  const cardHtml = (o, cls) => `<div class="swipe ${cls}" data-card><span class="stamp yes">KEEP</span><span class="stamp no">SKIP</span><div class="collage-wrap" style="flex:1;min-height:0">${collage(o.itemIds)}</div><div class="cap">${o.itemIds.map(id => esc(item(id).name)).join(' · ')}</div></div>`;
  return `
    <div class="row" style="margin-top:14px">
      <select class="mini" id="wx" aria-label="Weather"><option value="">Any weather</option>${options(L.WEATHERS, ui.weather, cap)}</select>
      <select class="mini" id="occ" aria-label="Occasion"><option value="">Any occasion</option>${options(Object.keys(L.OCCASIONS), ui.occasion, cap)}</select>
      <span class="small mute">${d.length ? d.length + ' to go' : ''}</span>
    </div>
    ${d.length ? `<div class="deck" id="deck">${d[1] ? cardHtml(d[1], 'back') : ''}${cardHtml(d[0], 'front')}</div>
      <div class="deckbtns"><button class="round" id="no" aria-label="Skip">✕</button><button class="round" id="edit" aria-label="Open in builder" title="Open in builder">✎</button><button class="round yes" id="yes" aria-label="Keep this look">♥</button></div>
      <p class="small mute" style="text-align:center;margin-top:10px">Swipe right to keep, left to skip.</p>`
      : `<div class="empty" style="margin-top:16px"><b>That's all of them</b>${st.items.some(i => i.type === 'top') && st.items.some(i => i.type === 'bottom') && st.items.some(i => i.type === 'shoes') ? 'Shuffle for a fresh set, or loosen the filters.' : 'An outfit needs at least a top, a bottom and shoes.'}<br><br><button class="btn primary" id="reshuffle">${icons.shuffle} Shuffle again</button></div>`}`;
}
function mountDeck(view, ui) {
  const card = $('.swipe.front', view); if (!card) return null;
  const decide = (keep) => {
    const o = ui.deck[0]; if (!o) return;
    card.style.transition = 'transform .25s, opacity .25s'; card.style.transform = `translateX(${keep ? 520 : -520}px) rotate(${keep ? 18 : -18}deg)`; card.style.opacity = '0';
    setTimeout(() => { ui.deck = ui.deck.slice(1); if (keep) commit({ op: 'look.save', look: { name: 'Look ' + (app.state.looks.length + 1), itemIds: o.itemIds } }, 'Saved to your looks'); else app.render(); }, 200);
  };
  let sx = 0, dx = 0, drag = false;
  const down = (e) => { drag = true; sx = e.clientX; dx = 0; card.style.transition = 'none'; card.setPointerCapture(e.pointerId); };
  const move = (e) => { if (!drag) return; dx = e.clientX - sx; card.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; $('.stamp.yes', card).style.opacity = Math.max(0, Math.min(1, dx / 90)); $('.stamp.no', card).style.opacity = Math.max(0, Math.min(1, -dx / 90)); };
  const up = () => { if (!drag) return; drag = false; if (Math.abs(dx) > 100) return decide(dx > 0); card.style.transition = 'transform .2s'; card.style.transform = ''; $$('.stamp', card).forEach(s => (s.style.opacity = 0)); };
  card.addEventListener('pointerdown', down); card.addEventListener('pointermove', move); card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
  $('#yes', view).onclick = () => decide(true); $('#no', view).onclick = () => decide(false);
  $('#edit', view).onclick = () => { ui.picked = [...ui.deck[0].itemIds]; ui.mode = 'build'; app.render(); };
  const key = (e) => { if (app.tab !== 'outfits' || ui.mode !== 'ideas' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') decide(true); if (e.key === 'ArrowLeft') decide(false); };
  document.addEventListener('keydown', key);
  return () => document.removeEventListener('keydown', key);
}

// ----- saved -----
function savedHtml(st) {
  if (!st.looks.length) return `<div class="empty" style="margin-top:16px"><b>No saved looks yet</b>Build an outfit or swipe through Ideas and keep the ones you like.</div>`;
  return `<div class="grid" style="margin-top:16px">${[...st.looks].reverse().map(l => `<button class="look" data-look="${l.id}">${collage(l.itemIds)}<div class="t">${esc(l.name)}</div><div class="small mute">${l.itemIds.length} pieces</div></button>`).join('')}</div>`;
}
function lookSheet(id) {
  const l = app.state.looks.find(x => x.id === id); if (!l) return;
  const body = sheet(l.name, `<div style="max-width:340px;margin:0 auto;aspect-ratio:1/1">${collage(l.itemIds)}</div>
    <p class="small mute" style="text-align:center">${l.itemIds.map(i => esc(item(i)?.name || '')).join(' · ')}</p>
    <label class="field"><span>Name</span><input class="input" id="nm" value="${esc(l.name)}"></label>
    <div class="row" style="margin-top:14px"><button class="btn primary" data-a="plan">Plan it</button><button class="btn" data-a="wore">Wore today</button><button class="btn" data-a="open">Open in builder</button><button class="btn" data-a="rename">Rename</button><button class="btn ghost danger" data-a="del">Delete</button></div>`);
  body.onclick = (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const name = $('#nm', body).value.trim() || l.name; closeSheet();
    if (a === 'plan') planSheet(l.itemIds);
    if (a === 'wore') commit({ op: 'wear.log', date: localToday(), itemIds: l.itemIds }, 'Logged for today');
    if (a === 'open') go('outfits', { mode: 'build', picked: [...l.itemIds] });
    if (a === 'rename') commit({ op: 'look.save', look: { ...l, name } }, 'Renamed');
    if (a === 'del') commit({ op: 'look.remove', id }, 'Look deleted');
  };
}
