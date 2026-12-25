import { app, $, icons, load, onChange, toast, saveChip } from './core.js';
import { closetView } from './closet.js';
import { outfitsView } from './outfits.js';
import { plannerView } from './planner.js';
import { manageView } from './manage.js';
import { buyView } from './buy.js';

const TABS = [['closet', 'Closet'], ['outfits', 'Outfits'], ['planner', 'Planner'], ['manage', 'Manage'], ['buy', 'Buy']];
const VIEWS = { closet: closetView, outfits: outfitsView, planner: plannerView, manage: manageView, buy: buyView };

function renderTabs() {
  $('#tabs').innerHTML = `<div class="brand">Closet</div>` + TABS.map(([k, label]) => `<button class="tab ${app.tab === k ? 'on' : ''}" data-tab="${k}" aria-current="${app.tab === k ? 'page' : 'false'}">${icons[k]}<span>${label}</span></button>`).join('') + `<div class="save">${saveChip()}</div>`;
}
let cleanup = null;
function render() {
  renderTabs();
  if (!app.ready) return;
  const view = $('#view');
  // keep focus + caret in text inputs across re-renders
  const a = document.activeElement, keep = a && a.dataset && a.dataset.keep && view.contains(a) ? { k: a.dataset.keep, s: a.selectionStart, e: a.selectionEnd } : null;
  if (cleanup) { cleanup(); cleanup = null; }
  cleanup = VIEWS[app.tab](view) || null;
  if (keep) { const el = view.querySelector(`[data-keep="${keep.k}"]`); if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch {} } }
}
app.render = render;
onChange(render);
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; app.tab = b.dataset.tab; history.replaceState(null, '', '#' + app.tab); render(); window.scrollTo(0, 0); });
const h = location.hash.slice(1); if (VIEWS[h]) app.tab = h;
renderTabs();
load().catch((e) => { $('#view').innerHTML = `<div class="empty"><b>The closet could not be opened</b>${e.message}<br><br><button class="btn primary" onclick="location.reload()">Try again</button></div>`; toast(e.message, true); });
