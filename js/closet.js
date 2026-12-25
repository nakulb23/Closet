import { app, L, $, esc, icons, pieceCard, photoBox, sheet, closeSheet, commit, go, dot, colorName, money, fmtDate, localToday, cap } from './core.js';

export function closetView(view) {
  const ui = app.ui.closet, st = app.state;
  const { counts, last } = L.wearCounts(st);
  const stats = L.closetStats(st);
  let list = st.items.filter(i => (ui.type === 'all' || i.type === ui.type) && (!ui.color || i.colorFamily === ui.color));
  if (ui.q) { const q = ui.q.toLowerCase(); list = list.filter(i => (i.brand + ' ' + i.name + ' ' + i.color + ' ' + L.KIND_LABEL[i.kind]).toLowerCase().includes(q)); }
  const sorters = { new: (a, b) => (b.date || b.addedAt || '').localeCompare(a.date || a.addedAt || ''), most: (a, b) => (counts[b.id] || 0) - (counts[a.id] || 0), least: (a, b) => (counts[a.id] || 0) - (counts[b.id] || 0), brand: (a, b) => (a.brand || '').localeCompare(b.brand || '') };
  list.sort(sorters[ui.sort]);
  const colors = Object.keys(L.COLORS).filter(c => stats.byColor[c]);
  const maxW = Math.max(0, ...Object.values(counts));
  view.innerHTML = `
    <div class="head"><div><h1>Closet</h1><p>Everything you own, at a glance.</p></div></div>
    ${st.items.length ? `<div class="stats"><div class="stat a"><b>${stats.total}</b><span>pieces</span></div><div class="stat b"><b>${stats.outfits.toLocaleString()}</b><span>outfits possible</span></div><div class="stat c"><b>${stats.neverWorn}</b><span>not worn yet</span></div></div>` : ''}
    <div class="search"><span>${icons.search}</span><input class="input" data-keep="q" id="q" placeholder="Search brand, piece or color" value="${esc(ui.q)}" autocomplete="off"></div>
    <div class="chips" style="margin-top:12px" id="types">
      <button class="chip ${ui.type === 'all' ? 'on' : ''}" data-type="all">All <span class="n">${st.items.length}</span></button>
      ${L.TYPES.filter(t => stats.byType[t]).map(t => `<button class="chip ${ui.type === t ? 'on' : ''}" data-type="${t}">${L.TYPE_LABEL[t]} <span class="n">${stats.byType[t]}</span></button>`).join('')}
    </div>
    <div class="row" style="justify-content:space-between;margin:4px 0 12px">
      <div class="chips" id="colors" style="padding-bottom:0">${colors.map(c => `<button class="dotbtn ${ui.color === c ? 'on' : ''}" data-color="${c}" aria-label="${colorName(c)}" aria-pressed="${ui.color === c}">${dot(c)}</button>`).join('')}</div>
      <select class="mini" id="sort" aria-label="Sort"><option value="new" ${ui.sort === 'new' ? 'selected' : ''}>Newest</option><option value="most" ${ui.sort === 'most' ? 'selected' : ''}>Most worn</option><option value="least" ${ui.sort === 'least' ? 'selected' : ''}>Least worn</option><option value="brand" ${ui.sort === 'brand' ? 'selected' : ''}>Brand A–Z</option></select>
    </div>
    ${list.length ? `<div class="grid" id="grid">${list.map(it => { const n = counts[it.id] || 0; return pieceCard(it, { badge: `<span class="badge ${n && n === maxW ? 'hot' : n ? '' : 'new'}">${n ? `Worn ${n}×` : 'Not worn yet'}</span>` }); }).join('')}</div>`
      : st.items.length ? `<div class="empty"><b>Nothing matches</b>Try a different search or clear the filters.<br><br><button class="btn" id="clear">Clear filters</button></div>`
      : `<div class="empty"><b>Your closet is empty</b>Add your first piece from a photo, a link or a receipt.<br><br><button class="btn primary" id="add">${icons.plus} Add a piece</button></div>`}`;

  view.onclick = (e) => {
    const t = e.target.closest('[data-type]'); if (t) { ui.type = t.dataset.type; return app.render(); }
    const c = e.target.closest('[data-color]'); if (c) { ui.color = ui.color === c.dataset.color ? '' : c.dataset.color; return app.render(); }
    const p = e.target.closest('[data-act="open"]'); if (p) return openPiece(p.dataset.id);
    if (e.target.closest('#clear')) { Object.assign(ui, { q: '', type: 'all', color: '' }); return app.render(); }
    if (e.target.closest('#add')) return go('manage', { mode: 'add' });
  };
  $('#q', view).oninput = (e) => { ui.q = e.target.value; app.render(); };
  $('#sort', view).onchange = (e) => { ui.sort = e.target.value; app.render(); };
}

export function openPiece(id) {
  const it = app.state.items.find(i => i.id === id); if (!it) return;
  const { counts, last } = L.wearCounts(app.state);
  const n = counts[id] || 0;
  const body = sheet(it.name, `
    <div class="formgrid" style="align-items:start">
      <div style="border:1px solid var(--line);border-radius:16px;overflow:hidden">${photoBox(it)}</div>
      <div class="stack">
        <dl class="kv">
          ${it.brand ? `<dt>Brand</dt><dd>${esc(it.brand)}</dd>` : ''}
          <dt>Type</dt><dd>${L.KIND_LABEL[it.kind]}</dd>
          <dt>Color</dt><dd>${dot(it.colorFamily, 'xs')} ${esc(it.color || colorName(it.colorFamily))}</dd>
          ${it.size ? `<dt>Size</dt><dd>${esc(it.size)}</dd>` : ''}
          ${it.price ? `<dt>Paid</dt><dd>${money(it.price)}${n ? ` · ${money(it.price / n)} per wear` : ''}</dd>` : ''}
          ${it.date ? `<dt>Bought</dt><dd>${fmtDate(it.date)}</dd>` : ''}
          <dt>Worn</dt><dd>${n ? `${n}× · last ${fmtDate(last[id], { month: 'short', day: 'numeric' }) || 'not logged'}` : 'Not yet'}</dd>
        </dl>
        ${it.notes ? `<p class="mute small" style="margin:0">${esc(it.notes)}</p>` : ''}
      </div>
    </div>
    <div class="row" style="margin-top:16px">
      <button class="btn primary grow" data-a="style">${icons.spark} Style this</button>
      <button class="btn grow" data-a="wore">Wore it today</button>
      <button class="btn" data-a="edit">Edit</button>
    </div>`);
  body.onclick = (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    closeSheet();
    if (a === 'style') go('outfits', { mode: 'build', picked: [id] });
    if (a === 'wore') commit({ op: 'wear.log', date: localToday(), itemIds: [id] }, 'Logged for today');
    if (a === 'edit') go('manage', { mode: 'edit', editId: id, draft: null });
  };
}
