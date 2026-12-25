import { app, L, $, $$, esc, icons, thumbs, sheet, closeSheet, commit, go, toast, item, photoSrc, options, cap, localToday, fmtDate, pieceCard } from './core.js';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function plannerView(view) {
  const ui = app.ui.planner, st = app.state;
  if (!ui.week) ui.week = L.weekStart(localToday());
  const head = `<div class="head"><div><h1>Planner</h1><p>Decide what to wear before the day starts.</p></div></div>
    <div class="seg">${[['week', 'Week'], ['trips', `Trips${st.trips.length ? ' · ' + st.trips.length : ''}`], ['log', 'Wear log']].map(([k, l]) => `<button class="${ui.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>`;
  view.innerHTML = head + (ui.mode === 'week' ? weekHtml(ui, st) : ui.mode === 'trips' ? tripsHtml(ui, st) : logHtml(st));

  view.onclick = (e) => {
    const q = (s) => e.target.closest(s);
    const m = q('[data-mode]'); if (m) { ui.mode = m.dataset.mode; return app.render(); }
    if (q('#prev')) { ui.week = L.addDays(ui.week, -7); return app.render(); }
    if (q('#next')) { ui.week = L.addDays(ui.week, 7); return app.render(); }
    if (q('#thisweek')) { ui.week = L.weekStart(localToday()); return app.render(); }
    if (q('#fill')) {
      const all = q('#fill').dataset.all === '1';
      const entries = L.fillWeek(st, ui.week, { onlyEmpty: !all, seed: Date.now() % 9973 });
      const n = Object.keys(entries).length;
      if (!n) return toast(st.items.length ? 'Nothing to fill. You need at least a top, a bottom and shoes that work together.' : 'Add some clothes first.', true);
      return commit({ op: 'plan.setMany', entries }, `Planned ${n} day${n > 1 ? 's' : ''}`);
    }
    const pick = q('[data-pick]'); if (pick) return daySheet(pick.dataset.pick);
    const wore = q('[data-wore]'); if (wore) { const d = wore.dataset.wore; return commit({ op: 'wear.log', date: d, itemIds: st.plan[d].itemIds }, 'Logged as worn'); }
    const clr = q('[data-clear]'); if (clr) return commit({ op: 'plan.set', date: clr.dataset.clear, entry: { itemIds: [] } });
    // trips
    if (q('#newTrip')) return tripForm();
    const tr = q('[data-trip]'); if (tr) { ui.tripId = ui.tripId === tr.dataset.trip ? null : tr.dataset.trip; return app.render(); }
    const rp = q('[data-replan]'); if (rp) { const t = st.trips.find(x => x.id === rp.dataset.replan); return commit({ op: 'trip.save', trip: { ...t, ...L.planTrip(st, t, Date.now() % 9973) } }, 'Trip re-planned'); }
    const dt = q('[data-deltrip]'); if (dt) { if (confirm('Delete this trip?')) commit({ op: 'trip.remove', id: dt.dataset.deltrip }, 'Trip deleted'); return; }
    // log
    if (q('#logNew')) return logSheet();
    const dl = q('[data-dellog]'); if (dl) return commit({ op: 'wear.remove', id: dl.dataset.dellog }, 'Removed from log');
  };
  view.onchange = (e) => {
    const t = e.target;
    if (t.dataset.wx) commit({ op: 'plan.set', date: t.dataset.wx, entry: { weather: t.value } });
    if (t.dataset.occ) commit({ op: 'plan.set', date: t.dataset.occ, entry: { occasion: t.value } });
    if (t.dataset.packitem || t.dataset.packextra) {
      const trip = st.trips.find(x => x.id === t.dataset.tid); if (!trip) return;
      const next = { ...trip, packing: trip.packing.map(p => (p.itemId === t.dataset.packitem ? { ...p, packed: t.checked } : p)), extras: trip.extras.map((x, i) => (String(i) === t.dataset.packextra ? { ...x, packed: t.checked } : x)) };
      commit({ op: 'trip.save', trip: next });
    }
  };
}

function weekHtml(ui, st) {
  const today = localToday();
  const days = [...Array(7)].map((_, i) => L.addDays(ui.week, i));
  const planned = days.filter(d => st.plan[d]?.itemIds?.length).length;
  const worn = (d) => { const ids = st.plan[d]?.itemIds || []; return ids.length && st.wearLog.some(w => w.date === d && ids.every(id => w.itemIds.includes(id))); };
  return `
    <div class="row" style="justify-content:space-between;margin:14px 0 12px">
      <div class="row"><button class="iconbtn" id="prev" aria-label="Previous week">${icons.back}</button><b>${fmtDate(days[0], { month: 'short', day: 'numeric' })} – ${fmtDate(days[6], { month: 'short', day: 'numeric' })}</b><button class="iconbtn" id="next" aria-label="Next week">${icons.fwd}</button>${ui.week !== L.weekStart(today) ? `<button class="btn sm ghost" id="thisweek">This week</button>` : ''}</div>
      <button class="btn primary" id="fill" data-all="${planned === 7 ? 1 : 0}">${icons.spark} ${planned === 7 ? 'Reshuffle the week' : planned ? 'Fill the empty days' : 'Fill my week'}</button>
    </div>
    <div class="stack">${days.map((d, i) => { const p = st.plan[d] || {}; const has = p.itemIds?.length; return `
      <div class="card day ${d === today ? 'today' : ''}">
        <div class="when"><span>${DOW[i]}</span><b>${Number(d.slice(8))}</b></div>
        <div>
          <div class="row" style="margin-bottom:10px">
            <select class="mini" data-wx="${d}" aria-label="Weather for ${DOW[i]}">${options(L.WEATHERS, p.weather || 'mild', cap)}</select>
            <select class="mini" data-occ="${d}" aria-label="Occasion for ${DOW[i]}">${options(Object.keys(L.OCCASIONS), p.occasion || (i >= 5 ? 'casual' : 'smart casual'), cap)}</select>
            ${worn(d) ? `<span class="pill good">Worn</span>` : ''}
          </div>
          ${has ? thumbs(p.itemIds) : `<span class="mute small">Nothing planned</span>`}
          <div class="row" style="margin-top:10px">
            <button class="btn sm ${has ? '' : 'soft'}" data-pick="${d}">${has ? 'Change' : 'Pick an outfit'}</button>
            ${has && !worn(d) && d <= today ? `<button class="btn sm soft" data-wore="${d}">I wore this</button>` : ''}
            ${has ? `<button class="btn sm ghost" data-clear="${d}">Clear</button>` : ''}
          </div>
        </div>
      </div>`; }).join('')}</div>
    <p class="small mute" style="margin-top:12px">Weather is set by you for each day. Outfits follow it: cold days get a jacket, hot days skip layers.</p>`;
}

function daySheet(date) {
  const st = app.state, p = st.plan[date] || {};
  const wd = (new Date(date + 'T12:00:00').getDay() + 6) % 7;
  const weather = p.weather || 'mild', occasion = p.occasion || (wd >= 5 ? 'casual' : 'smart casual');
  let opts = L.generateOutfits(st, { weather, occasion, limit: 6, seed: Date.now() % 9973 });
  if (!opts.length) opts = L.generateOutfits(st, { weather, limit: 6, seed: 3 });
  const row = (ids, label, key) => `<div class="listrow"><div class="grow">${label ? `<div class="small mute" style="margin-bottom:4px">${esc(label)}</div>` : ''}${thumbs(ids)}</div><button class="btn sm primary" data-use="${key}">Wear this</button></div>`;
  const body = sheet(fmtDate(date, { weekday: 'long', month: 'short', day: 'numeric' }), `
    <p class="mute small" style="margin-top:0">${cap(weather)} · ${cap(occasion)}</p>
    ${opts.length ? opts.map((o, i) => row(o.itemIds, '', 'o' + i)).join('') : `<div class="empty">No complete outfit fits ${weather} weather and a ${occasion} day. Change the weather or occasion, or build your own.</div>`}
    ${st.looks.length ? `<h3 style="margin:16px 0 4px">Saved looks</h3>${st.looks.slice(-6).reverse().map(l => row(l.itemIds, l.name, 'l' + l.id)).join('')}` : ''}
    <div class="row" style="margin-top:14px"><button class="btn block" id="own">Build my own in Outfits</button></div>`);
  body.onclick = (e) => {
    const u = e.target.closest('[data-use]')?.dataset.use;
    if (u) { const ids = u[0] === 'o' ? opts[Number(u.slice(1))].itemIds : st.looks.find(l => l.id === u.slice(1)).itemIds; closeSheet(); return commit({ op: 'plan.set', date, entry: { itemIds: ids, weather, occasion } }, 'Planned'); }
    if (e.target.closest('#own')) { closeSheet(); go('outfits', { mode: 'build', picked: [...(p.itemIds || [])], planDate: date }); }
  };
}

// ----- trips -----
function tripsHtml(ui, st) {
  const list = [...st.trips].sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  return `<div class="row" style="margin:14px 0 12px;justify-content:space-between"><span class="mute">Outfits for each day and a packing list that reuses shoes and bottoms.</span><button class="btn primary" id="newTrip">${icons.plus} New trip</button></div>
    ${list.length ? `<div class="stack">${list.map(t => { const total = t.packing.length + t.extras.length, done = t.packing.filter(p => p.packed).length + t.extras.filter(p => p.packed).length; const open = ui.tripId === t.id; return `
      <div class="card">
        <button data-trip="${t.id}" style="width:100%;text-align:left" aria-expanded="${open}">
          <div class="row" style="justify-content:space-between"><div><h2>${esc(t.name)}</h2><div class="mute small">${fmtDate(t.start, { month: 'short', day: 'numeric' })} – ${fmtDate(t.end)} · ${cap(t.weather)} · ${cap(t.occasion)}</div></div><span class="pill ${done === total && total ? 'good' : 'maybe'}">${done}/${total} packed</span></div>
          <div class="bar"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div>
        </button>
        ${open ? `
          <h3 style="margin:16px 0 6px">Packing list</h3>
          ${t.packing.map(p => { const it = item(p.itemId); return it ? `<label class="check ${p.packed ? 'done' : ''}"><input type="checkbox" data-tid="${t.id}" data-packitem="${p.itemId}" ${p.packed ? 'checked' : ''}>${thumbs([p.itemId])}<span class="tx">${esc(L.describeItem(it))}</span></label>` : ''; }).join('')}
          ${t.extras.map((x, i) => `<label class="check ${x.packed ? 'done' : ''}"><input type="checkbox" data-tid="${t.id}" data-packextra="${i}" ${x.packed ? 'checked' : ''}><span class="tx">${esc(x.text)}</span></label>`).join('')}
          <h3 style="margin:16px 0 6px">Day by day</h3>
          ${t.days.map(d => `<div class="listrow"><div style="width:86px" class="small"><b>${fmtDate(d.date, { weekday: 'short' })}</b><br><span class="mute">${fmtDate(d.date, { month: 'short', day: 'numeric' })}</span></div>${thumbs(d.itemIds)}</div>`).join('') || '<p class="mute small">No complete outfits fit this trip. Change the weather or add pieces.</p>'}
          <div class="row" style="margin-top:12px"><button class="btn sm" data-replan="${t.id}">${icons.shuffle} Re-plan outfits</button><button class="btn sm ghost danger" data-deltrip="${t.id}">Delete trip</button></div>` : ''}
      </div>`; }).join('')}</div>` : `<div class="empty"><b>No trips yet</b>Add a trip to get outfits for each day and a packing list.</div>`}`;
}
function tripForm() {
  const t0 = localToday();
  const body = sheet('New trip', `<div class="formgrid">
      <label class="field full"><span>Where to?</span><input class="input" id="tn" placeholder="India"></label>
      <label class="field"><span>Leave</span><input class="input" type="date" id="ts" value="${t0}"></label>
      <label class="field"><span>Return</span><input class="input" type="date" id="te" value="${L.addDays(t0, 4)}"></label>
      <label class="field"><span>Weather there</span><select class="input" id="tw">${options(L.WEATHERS, 'mild', cap)}</select></label>
      <label class="field"><span>Mostly</span><select class="input" id="to">${options(Object.keys(L.OCCASIONS), 'casual', cap)}</select></label>
    </div><div class="row" style="margin-top:14px"><button class="btn primary grow" id="ok">Plan the trip</button></div>`);
  $('#ok', body).onclick = () => {
    const trip = { name: $('#tn', body).value.trim() || 'Trip', start: $('#ts', body).value, end: $('#te', body).value, weather: $('#tw', body).value, occasion: $('#to', body).value };
    if (!trip.start || !trip.end || trip.end < trip.start) return toast('Check the dates: return is before leaving.', true);
    const id = L.uid('t'); closeSheet(); app.ui.planner.tripId = id;
    commit({ op: 'trip.save', trip: { id, ...trip, ...L.planTrip(app.state, trip, Date.now() % 9973) } }, 'Trip planned');
  };
}

// ----- wear log -----
function logHtml(st) {
  const log = [...st.wearLog].sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="row" style="margin:14px 0 12px;justify-content:space-between"><span class="mute">${log.length ? `${log.length} entr${log.length > 1 ? 'ies' : 'y'}. Wear counts in Closet come from here.` : 'Every time you log an outfit, wear counts update.'}</span><button class="btn primary" id="logNew">${icons.plus} Log what I wore</button></div>
    ${log.length ? `<div class="card">${log.slice(0, 120).map(w => `<div class="listrow"><div style="width:86px" class="small"><b>${fmtDate(w.date, { weekday: 'short' })}</b><br><span class="mute">${fmtDate(w.date, { month: 'short', day: 'numeric' })}</span></div><div class="grow" style="overflow-x:auto">${thumbs(w.itemIds)}</div><button class="iconbtn" data-dellog="${w.id}" aria-label="Remove entry">${icons.x}</button></div>`).join('')}</div>` : `<div class="empty"><b>Nothing logged yet</b>Tap “I wore this” on a planned day, or log pieces by hand.</div>`}`;
}
function logSheet() {
  const sel = new Set();
  const draw = (body) => { $('#lg', body).innerHTML = app.state.items.map(i => pieceCard(i, { act: 'tog', cls: sel.has(i.id) ? 'picked' : '' })).join(''); $('#ok', body).disabled = !sel.size; $('#ok', body).textContent = sel.size ? `Log ${sel.size} piece${sel.size > 1 ? 's' : ''}` : 'Pick what you wore'; };
  const body = sheet('Log what I wore', `<label class="field"><span>When</span><input class="input" type="date" id="ld" value="${localToday()}"></label><div class="grid" id="lg" style="margin-top:12px;grid-template-columns:repeat(3,minmax(0,1fr))"></div><div class="row" style="margin-top:14px;position:sticky;bottom:0"><button class="btn primary grow" id="ok"></button></div>`);
  draw(body);
  body.onclick = (e) => {
    const t = e.target.closest('[data-act="tog"]'); if (t) { sel.has(t.dataset.id) ? sel.delete(t.dataset.id) : sel.add(t.dataset.id); return draw(body); }
    if (e.target.closest('#ok') && sel.size) { const d = $('#ld', body).value || localToday(); closeSheet(); commit({ op: 'wear.log', date: d, itemIds: [...sel] }, 'Logged'); }
  };
}
