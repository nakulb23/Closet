import { app, L, $, $$, esc, icons, sheet, closeSheet, commit, go, toast, item, photoSrc, options, cap, localToday, fmtDate, dot, colorName, photoFromFile, photoFromUrl, normalizePhoto, uploadPhoto, saveChip, money } from './core.js';
import { styleInClaude } from './outfits.js';

const blank = () => ({ brand: '', name: '', kind: '', color: '', colorFamily: '', size: '', price: '', date: '', notes: '', photo: null, storePhoto: null, url: '' });

export function manageView(view) {
  const ui = app.ui.manage;
  if (ui.mode === 'edit' && !item(ui.editId)) ui.mode = 'home';
  if (ui.mode === 'edit' && !ui.draft) ui.draft = { ...item(ui.editId), price: item(ui.editId).price ?? '' };
  if (ui.mode === 'add' && !ui.draft) ui.draft = blank();
  if (ui.mode === 'home') return home(view, ui);
  return form(view, ui);
}

function home(view, ui) {
  const st = app.state; const q = (ui.q || '').toLowerCase();
  const list = st.items.filter(i => !q || (i.brand + ' ' + i.name + ' ' + i.color).toLowerCase().includes(q)).sort((a, b) => (a.brand || '').localeCompare(b.brand || '') || a.name.localeCompare(b.name));
  const mcp = location.origin + '/api/mcp';
  view.innerHTML = `
    <div class="head"><div><h1>Manage</h1><p>Add, fix and protect what's in your closet.</p></div>${saveChip()}</div>
    <div class="card">
      <h2>Add a piece</h2>
      <div class="row" style="margin-top:12px">
        <button class="btn primary" data-add="photo">From a photo</button><button class="btn" data-add="link">From a link</button><button class="btn" data-add="receipt">From a receipt</button><button class="btn" data-add="hand">By hand</button>
        <input type="file" id="file" accept="image/*" hidden>
      </div>
    </div>
    <div class="section"><h2>Your pieces <span class="mute" style="font:500 14px Inter">${st.items.length}</span></h2>
      <div class="search"><span>${icons.search}</span><input class="input" id="mq" data-keep="mq" placeholder="Find a piece to edit" value="${esc(ui.q || '')}"></div>
      <div class="card" style="margin-top:10px;padding:4px 16px">${list.length ? list.map(i => `<div class="listrow"><div class="thumbs"><div class="th">${photoSrc(i) ? `<img loading="lazy" src="${photoSrc(i)}" alt="">` : 'No photo'}</div></div><div class="grow"><div class="small mute">${esc(i.brand)}</div><div style="font-weight:500">${esc(i.name)}</div><div class="small mute">${dot(i.colorFamily, 'xs')} ${esc(i.color || colorName(i.colorFamily))}${i.size ? ' · ' + esc(i.size) : ''}</div></div><button class="btn sm" data-edit="${i.id}">Edit</button></div>`).join('') : `<p class="mute" style="padding:12px 0">${st.items.length ? 'No piece matches.' : 'Nothing here yet.'}</p>`}</div>
    </div>
    <div class="section"><h2>Style notes</h2>
      <p class="mute" style="margin:0 0 8px">Fit, colors you avoid, dress code at work. Claude reads these before styling you.</p>
      <textarea class="input" id="notes" placeholder="Example: I prefer slim trousers, no logos at work, I run warm.">${esc(st.notes)}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn primary" id="saveNotes">Save notes</button></div>
    </div>
    <div class="section"><h2>Claude connection</h2>
      <div class="card stack">
        <p style="margin:0">Connect this closet to Claude once. After that Claude can read your closet, suggest outfits, save looks, plan days, log wears and add or edit pieces, using your existing Claude plan.</p>
        <div class="code" id="mcpUrl">${esc(mcp)}</div>
        <div class="row"><button class="btn sm" id="copyMcp">Copy address</button><button class="btn sm soft" id="tryClaude">${icons.spark} Try it in Claude</button></div>
        <ol class="steps mute small"><li>In Claude, open Settings → Connectors → Add custom connector.</li><li>Name it “Closet” and paste the address above. Leave sign-in settings empty.</li><li>Turn the connector on in a chat, then ask “What's in my closet?”</li></ol>
        <p class="small mute" style="margin:0">There is no sign-in on this app. Anyone who has this site's address or the address above can see and change the closet.</p>
      </div>
    </div>
    <div class="section"><h2>Backups</h2>
      <div class="card stack">
        <p style="margin:0">A copy of your closet is saved every day and kept for 60 days. ${app.storage === 'vercel-blob' ? 'Data and photos live in private storage, outside the code.' : '<b>Running on local test storage.</b>'}</p>
        <div class="row"><button class="btn primary sm" id="bkNow">Back up now</button><a class="btn sm" href="/api/data" download="closet-export.json">Download current data</a><button class="btn sm" id="importBtn">Import pieces</button></div>
        <div id="bkList" class="small mute">Loading backups…</div>
      </div>
    </div>`;
  loadBackups(view);
  $('#mq', view).oninput = (e) => { ui.q = e.target.value; app.render(); };
  $('#file', view).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    toast('Preparing photo…');
    try { const { path } = await photoFromFile(f); Object.assign(ui, { mode: 'add', draft: { ...blank(), photo: path, photoKind: 'own' } }); app.render(); } catch (err) { toast(err.message, true); }
  };
  view.onclick = (e) => {
    const q = (s) => e.target.closest(s);
    const a = q('[data-add]')?.dataset.add;
    if (a === 'photo') return $('#file', view).click();
    if (a === 'hand') { Object.assign(ui, { mode: 'add', draft: blank() }); return app.render(); }
    if (a === 'link') return linkSheet(ui);
    if (a === 'receipt') return receiptSheet();
    const ed = q('[data-edit]'); if (ed) { Object.assign(ui, { mode: 'edit', editId: ed.dataset.edit, draft: null }); app.render(); return window.scrollTo(0, 0); }
    if (q('#saveNotes')) return commit({ op: 'notes.set', notes: $('#notes', view).value }, 'Notes saved');
    if (q('#copyMcp')) return navigator.clipboard?.writeText(mcp).then(() => toast('Address copied'), () => toast('Select the address and copy it', true));
    if (q('#tryClaude')) return styleInClaude("What's in my closet? Then style me for today.");
    if (q('#bkNow')) return fetch('/api/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"now"}' }).then(r => r.json()).then(j => { if (j.error) throw new Error(j.error); toast('Backup saved'); loadBackups(view); }).catch(err => toast('Backup failed: ' + err.message, true));
    if (q('#importBtn')) return importSheet();
    const rs = q('[data-restore]');
    if (rs && confirm('Replace the current closet with this backup? A safety copy of the current closet is saved first.')) return fetch('/api/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'restore', name: rs.dataset.restore }) }).then(r => r.json()).then(j => { if (j.error) throw new Error(j.error); app.state = L.normalizeState(j.state); toast('Backup restored'); app.render(); }).catch(err => toast('Restore failed: ' + err.message, true));
  };
}
async function loadBackups(view) {
  try {
    const j = await (await fetch('/api/backup?list=1', { cache: 'no-store' })).json(); const el = $('#bkList', view); if (!el) return;
    el.innerHTML = j.backups?.length ? j.backups.slice(0, 12).map(b => `<div class="listrow"><div class="grow"><b style="color:var(--ink)">${esc(b.name.replace('backups/', '').replace('.json', ''))}</b><br>${fmtDate(String(b.at))} · ${Math.max(1, Math.round(b.size / 1024))} KB</div><a class="btn sm ghost" href="/api/backup?get=${encodeURIComponent(b.name)}">Download</a><button class="btn sm" data-restore="${esc(b.name)}">Restore</button></div>`).join('') : 'No backups yet. The first automatic one runs tonight; “Back up now” makes one immediately.';
  } catch { const el = $('#bkList', view); if (el) el.textContent = 'Could not load the backup list.'; }
}

// ----- add from link -----
function linkSheet(ui) {
  const body = sheet('Add from a link', `<label class="field"><span>Product page link</span><input class="input" id="lu" type="url" inputmode="url" placeholder="https://"></label><p class="small mute">The app reads the name, brand, price and main photo from the page. Some stores block this; if so, add the piece from a photo.</p><div class="row"><button class="btn primary grow" id="ok">Read the page</button></div>`);
  $('#ok', body).onclick = async () => {
    const url = $('#lu', body).value.trim(); if (!url) return;
    $('#ok', body).disabled = true; $('#ok', body).textContent = 'Reading…';
    try {
      const r = await fetch('/api/link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) }); const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const d = { ...blank(), name: (j.name || '').split(/ [|–-] /)[0].trim(), brand: j.brand || '', price: j.price || '', color: j.color || '', url: j.url };
      if (j.image) { try { const p = await photoFromUrl(j.image); d.photo = p.path; d.storePhoto = p.raw; d.photoKind = 'store'; } catch {} }
      closeSheet(); Object.assign(ui, { mode: 'add', draft: d }); app.render(); if (!d.photo) toast('Details found, but the photo could not be copied. Add one below.');
    } catch (err) { $('#ok', body).disabled = false; $('#ok', body).textContent = 'Read the page'; toast(err.message || 'Could not read that page', true); }
  };
}

// ----- add from receipt -----
export function parseReceipt(text) {
  const out = []; const lines = text.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  const date = (/(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text) || []); const iso = date.length ? `${date[3]}-${date[1].padStart(2, '0')}-${date[2].padStart(2, '0')}` : '';
  const skip = /subtotal|total|tax|shipping|discount|payment|visa|mastercard|amex|apple pay|order|saved|promo|gift|balance|change|bag\b|fee/i;
  for (let i = 0; i < lines.length; i++) {
    const m = /\$\s?(\d+(?:\.\d{2})?)\s*$/.exec(lines[i]) || /^\$\s?(\d+(?:\.\d{2})?)/.exec(lines[i]); if (!m) continue;
    let name = lines[i].replace(/\$\s?\d+(?:\.\d{2})?/g, '').replace(/[×x]\s?\d+\b/i, '').replace(/[|*]+/g, ' ').trim();
    if (name.length < 3 && i > 0) name = lines[i - 1];
    if (!name || skip.test(name)) continue;
    const ctx = [lines[i], lines[i + 1] || '', lines[i + 2] || ''].join(' ');
    const size = (/size:?\s*([\w./ ]{1,12}?)(?=\s{2,}|\s*(?:color|qty|quantity|\$|$))/i.exec(ctx) || [])[1] || '';
    const color = (/colou?r:?\s*([A-Za-z /-]{2,24}?)(?=\s{2,}|\s*(?:size|qty|quantity|\$|$))/i.exec(ctx) || [])[1] || '';
    out.push({ name: name.slice(0, 80), price: Number(m[1]), size: size.trim(), color: color.trim(), date: iso });
  }
  return out;
}
function receiptSheet() {
  let found = [];
  const body = sheet('Add from a receipt', `
    <p class="mute" style="margin-top:0">Paste the text of an order email or receipt. Each line with a price becomes a piece you can review.</p>
    <textarea class="input" id="rt" placeholder="Paste receipt text here"></textarea>
    <label class="field" style="margin-top:10px"><span>Store or brand</span><input class="input" id="rb" placeholder="Banana Republic"></label>
    <div class="row" style="margin-top:12px"><button class="btn primary" id="scan">Find the pieces</button><button class="btn soft" id="viaClaude">${icons.spark} Let Claude read my email receipts</button></div>
    <div id="found" style="margin-top:12px"></div>`);
  body.onclick = (e) => {
    if (e.target.closest('#viaClaude')) { closeSheet(); return styleInClaude('Find my most recent clothing receipts in Gmail and add any pieces that are not in my closet yet. Leave out returns, and ask me about anything that could be a gift.'); }
    if (e.target.closest('#scan')) {
      found = parseReceipt($('#rt', body).value);
      $('#found', body).innerHTML = found.length ? `<div class="card" style="padding:4px 16px">${found.map((f, i) => `<label class="check"><input type="checkbox" data-i="${i}" checked><span class="tx"><b>${esc(f.name)}</b><br><span class="small mute">${[f.color, f.size, money(f.price)].filter(Boolean).map(esc).join(' · ')}</span></span></label>`).join('')}</div><div class="row" style="margin-top:12px"><button class="btn primary grow" id="addAll">Add the checked pieces</button></div><p class="small mute">You can add photos and fix details afterwards.</p>` : `<div class="empty">No priced lines found. Paste more of the receipt, or add the piece by hand.</div>`;
    }
    if (e.target.closest('#addAll')) {
      const brand = $('#rb', body).value.trim();
      const items = $$('#found input:checked', body).map(c => ({ ...found[Number(c.dataset.i)], brand, source: 'receipt' }));
      if (!items.length) return; closeSheet(); commit({ op: 'item.addMany', items }, `Added ${items.length} piece${items.length > 1 ? 's' : ''}`);
    }
  };
}
function importSheet() {
  const body = sheet('Import pieces', `<p class="mute" style="margin-top:0">Paste a list of pieces as JSON (an array, or a full closet export). Pieces are added to what you already have.</p><textarea class="input" id="ij" style="min-height:180px;font:13px ui-monospace,monospace" placeholder='[{"brand":"Malbon","name":"Tierra Crewneck","color":"Midnight","size":"L","price":101,"date":"2026-11-22"}]'></textarea><div class="row" style="margin-top:12px"><button class="btn primary grow" id="ok">Import</button></div>`);
  $('#ok', body).onclick = () => {
    let j; try { j = JSON.parse($('#ij', body).value); } catch { return toast('That is not valid JSON.', true); }
    const items = Array.isArray(j) ? j : j.items || j.state?.items; if (!Array.isArray(items) || !items.length) return toast('No pieces found in that text.', true);
    if (items.some(i => i && i.photoUrl)) return bulkPhotos(items.filter(i => i && i.photoUrl), body);
    const have = new Set(app.state.items.map(i => (i.brand + '|' + i.name + '|' + i.color + '|' + i.size + '|' + (i.date || '')).toLowerCase()));
    const fresh = items.filter(i => i && i.name && !have.has(((i.brand || '') + '|' + i.name + '|' + (i.color || '') + '|' + (i.size || '') + '|' + (i.date || '')).toLowerCase())).map(({ id, ...rest }) => ({ ...rest, source: rest.source || 'import' }));
    if (!fresh.length) return toast('Those pieces are already in your closet.');
    closeSheet(); commit({ op: 'item.addMany', items: fresh }, `Imported ${fresh.length} piece${fresh.length > 1 ? 's' : ''}${fresh.length < items.length ? `, skipped ${items.length - fresh.length} duplicate${items.length - fresh.length > 1 ? 's' : ''}` : ''}`);
  };
}

// ----- add / edit form -----
function form(view, ui) {
  const d = ui.draft, editing = ui.mode === 'edit';
  const kind = d.kind || L.kindFromName(d.name), fam = d.colorFamily || L.colorFamily(d.color || d.name);
  const isShoe = L.KINDS[kind] === 'shoes';
  const src = d.photo ? '/api/photo?p=' + encodeURIComponent(d.photo) : '';
  const storeSrc = d.storePhoto && d.storePhoto !== d.photo ? '/api/photo?p=' + encodeURIComponent(d.storePhoto) : '';
  view.innerHTML = `
    <div class="head"><div><button class="btn sm ghost" id="back">${icons.back} Manage</button><h1 style="margin-top:6px">${editing ? 'Edit piece' : 'New piece'}</h1></div></div>
    <div class="card">
      <div class="formgrid" style="align-items:start">
        <div class="full">
          ${storeSrc ? `<div class="compare"><figure><div class="ph"><img src="${storeSrc}" alt="Store photo"></div><figcaption>Store photo</figcaption></figure><figure><div class="ph"><img src="${src}" alt="Closet photo"></div><figcaption>In your closet</figcaption></figure></div>`
            : `<div style="max-width:260px;margin:0 auto;border:1px solid var(--line);border-radius:16px;overflow:hidden"><div class="ph">${src ? `<img src="${src}" alt="Photo of this piece">` : `<div class="none"><span>No photo yet</span></div>`}</div></div>`}
          <div class="row" style="justify-content:center;margin-top:10px">
            <button class="btn sm primary" id="pFile">${src ? 'Replace photo' : 'Add photo'}</button><button class="btn sm" id="pLink">Photo from a link</button>${src ? `<button class="btn sm" id="pFlip">Flip left ↔ right</button><button class="btn sm ghost danger" id="pDel">Remove photo</button>` : ''}
            <input type="file" id="pInput" accept="image/*" hidden>
          </div>
          <p class="small mute" style="text-align:center;margin:8px 0 0">${isShoe ? '<b>Shoes point right.</b> If the toe points left, tap Flip. ' : ''}Photos are centered on a plain background so every piece is framed the same.</p>
        </div>
        <label class="field"><span>Brand</span><input class="input" name="brand" value="${esc(d.brand)}"></label>
        <label class="field"><span>Piece</span><input class="input" name="name" value="${esc(d.name)}" placeholder="Slim Travel Jean"></label>
        <label class="field"><span>Type</span><select class="input" name="kind">${options(Object.keys(L.KINDS), kind, k => L.KIND_LABEL[k])}</select></label>
        <label class="field"><span>Size</span><input class="input" name="size" value="${esc(d.size)}"></label>
        <label class="field"><span>Color name</span><input class="input" name="color" value="${esc(d.color)}" placeholder="Indigo rinse"></label>
        <label class="field"><span>Closest basic color</span><select class="input" name="colorFamily">${options(Object.keys(L.COLORS), fam, colorName)}</select></label>
        <label class="field"><span>Price paid</span><input class="input" name="price" inputmode="decimal" value="${esc(d.price ?? '')}"></label>
        <label class="field"><span>Bought on</span><input class="input" type="date" name="date" value="${esc(d.date || '')}"></label>
        <label class="field full"><span>Notes</span><input class="input" name="notes" value="${esc(d.notes || '')}"></label>
      </div>
      <div class="row" style="margin-top:16px"><button class="btn primary grow" id="save">${editing ? 'Save changes' : 'Add to closet'}</button><button class="btn" id="cancel">Cancel</button>${editing ? `<button class="btn ghost danger" id="del">Remove from closet</button>` : ''}</div>
    </div>`;
  const read = () => { $$('[name]', view).forEach(el => (d[el.name] = el.value)); return d; };
  const leave = () => { Object.assign(ui, { mode: 'home', draft: null, editId: null }); app.render(); window.scrollTo(0, 0); };
  const setPhoto = async (fn, msg) => { read(); toast(msg); try { const r = await fn(); d.photo = r.path; if (r.raw) { d.storePhoto = r.raw; d.photoKind = 'store'; } else if (!d.storePhoto) d.photoKind = 'own'; app.render(); } catch (err) { toast(err.message, true); } };
  $('[name=color]', view).onchange = (e) => { read(); d.colorFamily = L.colorFamily(e.target.value); app.render(); };
  $('[name=name]', view).onchange = () => { read(); if (!editing) { d.kind = L.kindFromName(d.name); app.render(); } };
  $('#pInput', view).onchange = (e) => { const f = e.target.files[0]; if (f) setPhoto(() => photoFromFile(f), 'Preparing photo…'); };
  view.onclick = (e) => {
    const q = (s) => e.target.closest(s);
    if (q('#back') || q('#cancel')) return leave();
    if (q('#pFile')) return $('#pInput', view).click();
    if (q('#pLink')) { const u = prompt('Paste a link to the photo (it should end in .jpg, .png or .webp)'); if (u) setPhoto(() => photoFromUrl(u.trim()), 'Copying photo…'); return; }
    if (q('#pFlip')) return setPhoto(async () => ({ path: await uploadPhoto({ dataUrl: await normalizePhoto(src, { flip: true }) }) }), 'Flipping…');
    if (q('#pDel')) { read(); d.photo = null; return app.render(); }
    if (q('#del')) { if (confirm('Remove this piece from your closet? Saved looks that use it lose it too.')) { const id = ui.editId; leave(); commit({ op: 'item.remove', id }, 'Removed'); } return; }
    if (q('#save')) {
      read(); if (!d.name.trim()) return toast('Give the piece a name.', true);
      const clean = { brand: d.brand, name: d.name, kind: d.kind, color: d.color, colorFamily: d.colorFamily, size: d.size, price: d.price, date: d.date || null, notes: d.notes, photo: d.photo, storePhoto: d.storePhoto, photoKind: d.photoKind || null, url: d.url || null };
      const op = editing ? { op: 'item.update', id: ui.editId, patch: clean } : { op: 'item.add', item: clean };
      leave(); commit(op, editing ? 'Changes saved' : 'Added to your closet');
    }
  };
}

// Bulk photos: [{"match":"Tierra Crewneck","color":"Midnight","photoUrl":"https://...","flip":false,"page":"https://..."}]
async function bulkPhotos(rows, body) {
  const norm = (x) => String(x || '').toLowerCase();
  const out = $('#ok', body); out.disabled = true;
  const log = document.createElement('div'); log.className = 'small'; log.style.marginTop = '12px'; body.appendChild(log);
  let done = 0; const fails = [];
  for (const r of rows) {
    const hits = app.state.items.filter(i => norm(i.name).includes(norm(r.match)) && (!r.color || norm(i.color) === norm(r.color)) && (!r.brand || norm(i.brand) === norm(r.brand)));
    if (!hits.length) { fails.push(`${r.match}: no matching piece`); continue; }
    out.textContent = `Photo ${done + fails.length + 1} of ${rows.length}…`;
    try {
      const ph = await photoFromUrl(r.photoUrl, { flip: !!r.flip });
      const patch = { photo: ph.path, storePhoto: ph.raw, photoKind: r.kind || 'store' }; if (r.page) patch.url = r.page;
      await commit(hits.map(h => ({ op: 'item.update', id: h.id, patch })));
      done++;
    } catch (e) { fails.push(`${r.match}: ${e.message}`); }
    log.innerHTML = `<b>${done} added</b>${fails.length ? `<br>${fails.map(esc).join('<br>')}` : ''}`;
  }
  out.textContent = 'Done'; toast(`${done} photo${done === 1 ? '' : 's'} added${fails.length ? `, ${fails.length} failed` : ''}`, !!fails.length);
}
