import { app, L, $, esc, icons, commit, go, toast, item, thumbs, options, dot, colorName, money, cap } from './core.js';

export function buyView(view) {
  const ui = app.ui.buy, st = app.state;
  const stats = L.closetStats(st), gaps = st.items.length ? L.findGaps(st, 8) : [];
  const top = Math.max(1, ...gaps.map(g => g.adds));
  const c = ui.check;
  view.innerHTML = `
    <div class="head"><div><h1>Buy</h1><p>Spend only on pieces that earn their place.</p></div></div>
    ${st.items.length ? `
    <div class="section" style="margin-top:0"><h2>Key gaps</h2>
      ${stats.notes.length ? `<div class="card" style="background:var(--sun);border-color:transparent;color:var(--sun-ink);margin-bottom:12px">${stats.notes.map(n => `<div>• ${esc(n)}</div>`).join('')}</div>` : ''}
      <div class="stack">${gaps.map(g => `<div class="card gap">${dot(g.colorFamily)}<div><b>${esc(g.name)}</b><div class="small mute">${g.mode === 'new' ? `Adds <b style="color:var(--ink)">${g.adds}</b> new outfit${g.adds === 1 ? '' : 's'}` : `Layers over <b style="color:var(--ink)">${g.adds}</b> of your outfits`}</div><div class="bar"><i style="width:${(g.adds / top) * 100}%"></i></div></div><div class="row" style="flex-direction:column;align-items:stretch"><button class="btn sm soft" data-wish='${esc(JSON.stringify({ name: g.name, kind: g.kind, colorFamily: g.colorFamily }))}'>${icons.plus} Wishlist</button><a class="btn sm ghost" target="_blank" rel="noopener" href="https://www.google.com/search?tbm=shop&q=${encodeURIComponent("men's " + g.name)}">Shop</a></div></div>`).join('') || `<div class="empty"><b>No obvious gaps</b>You own every staple this app checks for.</div>`}</div>
      <p class="small mute" style="margin-top:8px">Counted against the ${stats.outfits.toLocaleString()} top + bottom + shoes outfits you can already make.</p>
    </div>` : `<div class="empty"><b>Add your clothes first</b>Gaps are worked out from what you own.</div>`}
    <div class="section"><h2>Check before I buy</h2>
      <div class="card">
        <div class="formgrid">
          <label class="field full"><span>What are you looking at?</span><input class="input" id="cn" data-keep="cn" placeholder="Brown suede chelsea boots" value="${esc(ui.name || '')}"></label>
          <label class="field"><span>Type</span><select class="input" id="ck">${options(Object.keys(L.KINDS).filter(k => L.KINDS[k] !== 'accessory'), ui.kind || L.kindFromName(ui.name || ''), k => L.KIND_LABEL[k])}</select></label>
          <label class="field"><span>Color</span><select class="input" id="cc">${options(Object.keys(L.COLORS), ui.color || L.colorFamily(ui.name || ''), colorName)}</select></label>
          <label class="field full"><span>Price (optional)</span><input class="input" id="cp" inputmode="decimal" value="${esc(ui.price || '')}"></label>
        </div>
        <div class="row" style="margin-top:12px"><button class="btn primary grow" id="runCheck">Check it</button></div>
        ${c ? `<div class="card" style="margin-top:14px;box-shadow:none">
          <div class="row" style="justify-content:space-between"><b>${esc(c.piece.name || L.KIND_LABEL[c.piece.kind])}</b><span class="pill ${c.verdict === 'Good add' ? 'good' : c.verdict === 'Maybe' ? 'maybe' : 'skip'}">${c.verdict}</span></div>
          <p style="margin:8px 0">${esc(c.why)}${c.costPerOutfit ? ` That is ${money(c.costPerOutfit)} per outfit it unlocks.` : ''}</p>
          ${c.similar.length ? `<div class="small mute" style="margin-bottom:6px">Similar pieces you own</div>${thumbs(c.similar)}` : ''}
          <div class="row" style="margin-top:12px"><button class="btn sm soft" id="wishChecked">${icons.plus} Add to wishlist</button></div>
        </div>` : ''}
      </div>
    </div>
    <div class="section"><h2>Wishlist <span class="mute" style="font:500 14px Inter">${st.wishlist.length || ''}</span></h2>
      ${st.wishlist.length ? `<div class="card" style="padding:4px 16px">${st.wishlist.map(w => { const r = L.checkPurchase(st, { name: w.name, kind: w.kind, colorFamily: w.colorFamily, price: w.price }); return `<div class="listrow">${dot(w.colorFamily)}<div class="grow"><b>${esc(w.name)}</b><div class="small mute">${L.KIND_LABEL[w.kind]}${w.price ? ' · ' + money(w.price) : ''} · works in ${r.adds} outfit${r.adds === 1 ? '' : 's'}</div>${w.url ? `<a class="small" href="${esc(w.url)}" target="_blank" rel="noopener">Open link</a>` : ''}</div><button class="btn sm" data-bought="${w.id}">Bought it</button><button class="iconbtn" data-unwish="${w.id}" aria-label="Remove">${icons.x}</button></div>`; }).join('')}</div>` : `<div class="empty">Nothing on your wishlist. Add a gap above, or check a piece first.</div>`}
    </div>`;
  const readForm = () => { ui.name = $('#cn', view).value.trim(); ui.kind = $('#ck', view).value; ui.color = $('#cc', view).value; ui.price = $('#cp', view).value; };
  $('#cn', view).onchange = () => { const n = $('#cn', view).value; ui.name = n; ui.kind = L.kindFromName(n); ui.color = L.colorFamily(n); ui.price = $('#cp', view).value; ui.check = null; app.render(); };
  view.onclick = (e) => {
    const q = (s) => e.target.closest(s);
    const w = q('[data-wish]'); if (w) return commit({ op: 'wish.add', wish: JSON.parse(w.dataset.wish) }, 'Added to wishlist');
    if (q('#runCheck')) { readForm(); if (!ui.name) return toast('Say what the piece is.', true); ui.check = L.checkPurchase(st, { name: ui.name, kind: ui.kind, colorFamily: ui.color, price: ui.price }); return app.render(); }
    if (q('#wishChecked')) { readForm(); return commit({ op: 'wish.add', wish: { name: ui.name, kind: ui.kind, colorFamily: ui.color, price: ui.price } }, 'Added to wishlist'); }
    const un = q('[data-unwish]'); if (un) return commit({ op: 'wish.remove', id: un.dataset.unwish }, 'Removed');
    const b = q('[data-bought]'); if (b) { const x = st.wishlist.find(v => v.id === b.dataset.bought); commit({ op: 'wish.remove', id: x.id }); return go('manage', { mode: 'add', draft: { brand: '', name: x.name, kind: x.kind, color: colorName(x.colorFamily), colorFamily: x.colorFamily, size: '', price: x.price || '', date: new Date().toISOString().slice(0, 10), notes: '', photo: null, storePhoto: null, url: x.url || '' } }); }
  };
}
