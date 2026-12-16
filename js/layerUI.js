/* layerUI.js: redesigned layer management UI for svgMapDemo.
 * Drives the existing svgMap API (getRootLayersProps / setRootLayersProps /
 * refreshScreen), so it works with whatever layers ContainerDemo0.svg defines.
 * Replaces the generated #layerList table, the old zoom icons, and the
 * right-hand "layer specific UI" tab (which is re-homed inside Layer Info). */
(function () {
'use strict';

const KEY = 'hlmap.layerUI.v1';
const P = {
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M9.9 5.2A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A16.8 16.8 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  info: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1"/>',
  pencil: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  minusCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  chevron: '<path d="M6 15l6-6 6 6"/>'
};
const ic = (n, s = 16) => `<svg class="hl-i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const M = () => window.svgMap;

/* ---------- persisted state (keyed by layer title) ---------- */
const S = { selected: [], bookmarks: [], groups: {}, density: 'relaxed' };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* storage unavailable */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };

const pro = () => S.density === 'pro';
const U = { view: null, layer: null, tab: 'info', q: '', cat: 'All', preset: 'Default', pop: null };
const EDIT = {}, ORIG = {};
let root, pop, cache = null, drag = null;

/* ---------- layer data ---------- */
const props = () => (cache = cache || M().getRootLayersProps());
const isBase = l => /basemap/i.test(l.groupName || '') || l.groupFeature === 'switch'; // base maps: named *basemap* or any exclusive (switch) group
const catalog = () => props().filter(l => !isBase(l));
const find = t => props().find(l => l.title === t);
const sel = () => S.selected.map(find).filter(Boolean);

function meta(l) {
  let p = {};
  try { p = Object.fromEntries(new URLSearchParams((l.href || '').split('#')[1] || '')); } catch (e) { /* no params */ }
  const web = u => (/^https?:\/\//i.test(u || '') ? u : '');
  const group = l.groupName || 'Other';
  return { group, source: p.comment || group, desc: p.comment || group, link: web(p.link), legend: web(p.legend) };
}
function setVis(l, v) {
  M().setRootLayersProps(l.id, v, false);
  M().refreshScreen();
  cache = null;
}

/* ---------- actions on layers ---------- */
function add(t) {
  const l = find(t);
  if (!l) return;
  if (!S.selected.includes(t)) S.selected.unshift(t);
  setVis(l, true);
  try { const el = M().getLayer(l.id); if (el && el.parentNode) el.parentNode.appendChild(el); } catch (e) { /* keep order */ }
  save();
  // layers that ship their own controller (e.g. radar time slider) open Layer Info, like the old right-hand tab
  setTimeout(() => {
    const u = $('#layerSpecificUI');
    if (u && getComputedStyle(u).display !== 'none' && S.selected.includes(t)) openLayer(t, 'info');
  }, 900);
}
function removeLayer(t) {
  const l = find(t);
  S.selected = S.selected.filter(x => x !== t);
  if (l) setVis(l, false);
  if (U.view === 'layer' && U.layer === t) U.view = 'catalogue';
  save();
}
function toggleBookmark(t) {
  const i = S.bookmarks.indexOf(t);
  i < 0 ? S.bookmarks.push(t) : S.bookmarks.splice(i, 1);
  save();
}
const uniqueName = n => { n = (n || '').trim() || 'New group'; const b = n; let i = 2; while (S.groups[n]) n = `${b} ${i++}`; return n; };
function toggleInGroup(g, t) {
  const a = S.groups[g] || (S.groups[g] = []);
  const i = a.indexOf(t);
  i < 0 ? a.push(t) : a.splice(i, 1);
  save();
}
function applyOrder() {
  try {
    const ls = sel();
    for (let i = ls.length - 1; i >= 0; i--) {
      const el = M().getLayer(ls[i].id);
      if (el && el.parentNode) el.parentNode.appendChild(el);
    }
    M().refreshScreen();
  } catch (e) { console.warn('Could not reorder map layers', e); }
}

/* ---------- edit layer (colour options moved out of the old 3-dot menu) ---------- */
function layerEls(l) {
  const el = document.querySelector(`#mapcanvas [id="${l.id}"]`);
  let an = null;
  try { an = M().getSvgImages().root.querySelector(`animation[iid="${l.id}"]`); } catch (e) { /* none */ }
  return { el, an };
}
function readStyle(l) {
  if (EDIT[l.title]) return EDIT[l.title];
  const { el } = layerEls(l);
  let s = { op: 100, sat: 100, inv: 0, hue: 0 };
  if (el) {
    const f = el.style.filter || '';
    const g = n => { const m = f.match(new RegExp(n + '\\(([\\d.]+)')); return m ? parseFloat(m[1]) : null; };
    const o = parseFloat(getComputedStyle(el).opacity);
    s = { op: isNaN(o) ? 100 : Math.round(o * 100), sat: g('saturate') == null ? 100 : g('saturate'), inv: g('invert') || 0, hue: g('hue-rotate') || 0 };
  }
  if (!ORIG[l.title]) ORIG[l.title] = { ...s };
  return s;
}
function applyStyle(l, s) {
  EDIT[l.title] = s;
  let f = '';
  if (s.inv > 0) f += `invert(${s.inv}%) `;
  if (s.hue > 0) f += `hue-rotate(${s.hue}deg) `;
  if (s.sat !== 100) f += `saturate(${s.sat}%) `;
  const { el, an } = layerEls(l);
  if (el) { el.style.filter = f; el.style.opacity = s.op / 100; }
  if (an) { an.setAttribute('style', `filter:${f}`); an.setAttribute('opacity', s.op / 100); }
}
const SLIDERS = [['op', 'Opacity', 0, 100, '%'], ['sat', 'Saturation', 0, 200, '%'], ['inv', 'Hue Inversion', 0, 100, '%'], ['hue', 'Hue', 0, 360, '\u00b0']];
const PRESETS = ['Default', 'Pre 1', 'Pre 2'];

/* ---------- html builders ---------- */
function card(l, small, extra) {
  const m = meta(l), t = esc(l.title);
  const on = S.selected.includes(l.title), bm = S.bookmarks.includes(l.title);
  const addBtn = `<button class="hl-pill ${on ? 'ghost' : ''} ${small ? 'sm' : ''}" data-act="toggle-layer" data-t="${t}">${on ? 'Remove Layer' : 'Add Layer'}</button>`;
  const bmBtn = `<button class="hl-round ${bm ? 'is-on' : ''}" data-act="bookmark" data-t="${t}" aria-pressed="${bm}" title="${bm ? 'Remove bookmark' : 'Bookmark'}">${ic('bookmark', 15)}</button>`;
  const gpBtn = !pro() ? '' : `<button class="hl-round" data-act="group-pop" data-t="${t}" title="Add to group">${ic('plus', 15)}</button>`;
  const ex = extra || '';
  if (small) return `<div class="hl-card sm"><div class="hl-card-t">${t}</div><div class="hl-card-b">${addBtn}<span class="hl-sp"></span>${bmBtn}${gpBtn}${ex}</div></div>`;
  return `<div class="hl-card"><div class="hl-card-h"><div><div class="hl-card-t">${t}</div><div class="hl-card-d">${esc(m.desc)}</div></div>${ic('layers', 18)}</div><div class="hl-card-b">${addBtn}<span class="hl-sp"></span>${bmBtn}${gpBtn}${ex}</div></div>`;
}
const empty = (h, p) => `<div class="hl-empty"><strong>${esc(h)}</strong><p>${esc(p)}</p></div>`;

function suggestions() {
  const free = catalog().filter(l => !S.selected.includes(l.title));
  const g = new Set(sel().map(l => meta(l).group));
  const same = free.filter(l => g.has(meta(l).group));
  if (g.size) return same.concat(free.filter(l => !g.has(meta(l).group))).slice(0, 4);
  const seen = new Set();
  return free.filter(l => { const k = meta(l).group; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
}

/* ---------- rendering ---------- */
function renderList() {
  const ls = sel(), any = ls.some(l => l.visible);
  root.dataset.density = S.density;
  root.querySelectorAll('[data-act="density"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === S.density)));
  $('#hl-list-head').innerHTML = `<button class="hl-ib" data-act="master" title="${any ? 'Hide all layers' : 'Show all layers'}" aria-label="Toggle all layers">${ic(any ? 'eye' : 'eyeOff', 18)}</button><span class="hl-sp"></span>
    <button class="hl-ib" data-act="open-view" data-t="bookmarks" title="Bookmarked layers" aria-label="Bookmarked layers">${ic('bookmark', 18)}</button>
    ${pro() ? `<button class="hl-ib" data-act="open-view" data-t="groups" title="Layer groups" aria-label="Layer groups">${ic('layers', 18)}</button>` : ''}
    <button class="hl-ib danger" data-act="clear" title="Clear selected layers" aria-label="Clear selected layers">${ic('trash', 18)}</button>`;
  $('#hl-rows').innerHTML = ls.length ? ls.map(l => {
    const t = esc(l.title);
    return `<div class="hl-row ${l.visible ? '' : 'is-off'}" data-t="${t}">${pro() ? `<span class="hl-grip" data-grip title="Drag to reorder">${ic('grip', 16)}</span>` : ''}
      <button class="hl-vis" data-act="vis" data-t="${t}" aria-pressed="${l.visible}" title="${l.visible ? 'Hide layer' : 'Show layer'}">${ic(l.visible ? 'eye' : 'eyeOff', 13)}</button>
      <span class="hl-row-t" data-act="m-info" data-t="${t}" title="${t}">${t}</span><span class="hl-row-g">${esc(meta(l).group)}</span>
      <button class="hl-ib sm" data-act="more" data-t="${t}" aria-haspopup="menu" aria-label="Layer options for ${t}">${ic('more', 18)}</button></div>`;
  }).join('') : empty('No layers selected', 'Open the Layer Catalogue to add layers to the map.');
}

function renderSide() {
  const side = $('#hl-side');
  side.hidden = !U.view;
  if (!U.view) return;
  if (!pro() && U.view === 'groups') U.view = 'catalogue';
  const isLayer = U.view === 'layer';
  const tabs = isLayer ? [['info', 'Layer Info', 'info'], ['edit', 'Edit Layer', 'pencil']] : [['catalogue', 'Catalogue'], ['bookmarks', 'Bookmarks']].concat(pro() ? [['groups', 'Groups']] : []);
  const cur = isLayer ? U.tab : U.view;
  $('#hl-tabs').innerHTML = tabs.map(([id, label, i]) => `<button class="hl-tab ${cur === id ? 'is-on' : ''}" data-act="tab" data-t="${id}">${i ? ic(i, 15) : ''}${label}</button>`).join('');
  $('#hl-side-body').hidden = isLayer;
  $('#hl-layer-view').hidden = !isLayer;
  if (isLayer) return renderLayerView();
  if (U.view === 'catalogue') return renderCatalogue();
  if (U.view === 'bookmarks') return renderBookmarks();
  renderGroups();
}

function renderCatalogue() {
  const b = $('#hl-side-body');
  if (!$('#hl-cat-q', b)) {
    b.innerHTML = `<label class="hl-search">${ic('search', 16)}<input id="hl-cat-q" type="search" placeholder="Search layers" autocomplete="off" aria-label="Search layers"></label><div id="hl-chips" class="hl-chips"></div><div id="hl-res" class="hl-scroll"></div>`;
    $('#hl-cat-q').value = U.q;
  }
  const groups = ['All'].concat([...new Set(catalog().map(l => meta(l).group))]);
  if (!pro()) U.cat = 'All';
  $('#hl-chips').hidden = !pro();
  $('#hl-chips').innerHTML = groups.map(g => `<button class="hl-chip ${U.cat === g ? 'is-on' : ''}" data-act="cat" data-t="${esc(g)}">${esc(g)}</button>`).join('');
  renderResults();
}
function renderResults() {
  const q = U.q.trim().toLowerCase();
  const list = catalog().filter(l => (U.cat === 'All' || meta(l).group === U.cat) && (!q || (l.title + ' ' + meta(l).desc + ' ' + meta(l).group).toLowerCase().includes(q)));
  const sug = !q && U.cat === 'All' ? suggestions() : [];
  $('#hl-res').innerHTML =
    (sug.length ? `<h3 class="hl-h">Suggested layers</h3><div class="hl-grid">${sug.map(l => card(l, true)).join('')}</div><h3 class="hl-h">All layers</h3>` : '') +
    (list.length ? list.map(l => card(l)).join('') : empty('No matching layers', 'Try a different search or choose another group.'));
}
function renderBookmarks() {
  const ls = S.bookmarks.map(find).filter(Boolean);
  $('#hl-side-body').innerHTML = `<div class="hl-scroll">${ls.length ? ls.map(l => card(l)).join('') : empty('No bookmarks yet', 'Use the bookmark button on any layer to keep it here.')}</div>`;
}
function renderGroups() {
  const names = Object.keys(S.groups);
  const body = names.map(g => {
    const ls = S.groups[g].map(find).filter(Boolean), ge = esc(g);
    return `<section class="hl-group"><div class="hl-group-h"><div><div class="hl-card-t">${ge}</div><div class="hl-card-d">${ls.length} layer${ls.length === 1 ? '' : 's'}</div></div><span class="hl-sp"></span>
      <button class="hl-pill sm" data-act="g-add-all" data-g="${ge}" ${ls.length ? '' : 'disabled'}>Add all</button>
      <button class="hl-ib sm" data-act="g-rename" data-g="${ge}" title="Rename group" aria-label="Rename ${ge}">${ic('pencil', 15)}</button>
      <button class="hl-ib sm danger" data-act="g-del" data-g="${ge}" title="Delete group" aria-label="Delete ${ge}">${ic('trash', 15)}</button></div>
      ${ls.map(l => card(l, true, `<button class="hl-round" data-act="ungroup" data-t="${esc(l.title)}" data-g="${ge}" title="Remove from group">${ic('x', 14)}</button>`)).join('')}</section>`;
  }).join('');
  $('#hl-side-body').innerHTML = `<div class="hl-scroll"><button class="hl-pill full" data-act="g-new">New group</button>${body || empty('No groups yet', 'Create a group, or use the plus button on any layer to start one.')}</div>`;
}
function renderLayerView() {
  const l = find(U.layer);
  if (!l) { U.view = 'catalogue'; return renderSide(); }
  const m = meta(l), t = esc(l.title);
  $('#hl-info-meta').innerHTML = `<h2 class="hl-title">${t}</h2><p class="hl-src">Source: <b>${esc(m.source)}</b></p>
    ${pro() ? `<dl class="hl-dl"><dt>Group</dt><dd>${esc(m.group)}</dd><dt>Status</dt><dd>${l.visible ? 'Shown on map' : 'Hidden'}</dd></dl>` : ''}
    ${m.legend ? `<h3 class="hl-h">Legend</h3><img class="hl-legend" src="${esc(m.legend)}" alt="Legend for ${t}">` : ''}
    ${pro() && m.link ? `<a class="hl-link" href="${esc(m.link)}" target="_blank" rel="noopener">Open data provider</a>` : ''}`;
  $('#hl-info').hidden = U.tab !== 'info';
  $('#hl-edit').hidden = U.tab !== 'edit';
  if (U.tab === 'edit') renderEdit(l);
}
function renderEdit(l) {
  const s = readStyle(l);
  $('#hl-edit').innerHTML = `<h2 class="hl-title">${esc(l.title)}</h2>` + SLIDERS.filter(x => pro() || x[0] === 'op').map(([k, label, min, max, u]) =>
    `<div class="hl-sl"><div class="hl-sl-h"><span>${label}</span><output data-o="${k}">${s[k]}${u}</output></div><input class="hl-range" type="range" data-s="${k}" min="${min}" max="${max}" value="${s[k]}" style="--v:${(s[k] - min) / (max - min) * 100}%" aria-label="${label}"></div>`).join('') +
    (pro() ? `<h3 class="hl-h">Presets</h3><div class="hl-presets">${PRESETS.map(p => `<button class="hl-pill sm ${U.preset === p ? '' : 'ghost'}" data-act="preset" data-t="${p}">${p}</button>`).join('')}</div>` : '');
}
function renderBase() {
  const bs = props().filter(isBase), cur = bs.find(b => b.visible);
  const open = $('#hl-base').classList.contains('is-open');
  $('#hl-base').innerHTML = `<div class="hl-base-menu" ${open ? '' : 'hidden'} role="listbox" aria-label="Base maps">${bs.map(b =>
    `<button role="option" aria-selected="${b === cur}" class="hl-base-i ${b === cur ? 'is-on' : ''}" data-act="base-pick" data-t="${esc(b.title)}">${esc(b.title)}${b === cur ? ic('check', 14) : ''}</button>`).join('')}</div>
    <button class="hl-base-b" data-act="base-toggle" aria-expanded="${open}">${ic('map', 16)}<span>${esc(cur ? cur.title : 'Base map')}</span>${ic('chevron', 14)}</button>`;
  $('#hl-base').hidden = !bs.length;
}
function renderAll() { renderList(); renderBase(); renderSide(); if (U.pop) renderPop(); }

/* ---------- popovers, dialogs, toast ---------- */
function showPop(html, rect, mode) {
  pop.innerHTML = html; pop.hidden = false;
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let x = mode === 'side' ? rect.right + 10 : rect.left, y = mode === 'side' ? rect.top - 6 : rect.bottom + 6;
  x = Math.max(8, Math.min(x, innerWidth - w - 8)); y = Math.max(8, Math.min(y, innerHeight - h - 8));
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
function closePop() { U.pop = null; pop.hidden = true; pop.innerHTML = ''; }
function renderPop() {
  const { type, t, rect } = U.pop;
  if (type === 'menu') {
    const bm = S.bookmarks.includes(t), te = esc(t);
    return showPop(`<div class="hl-menu" role="menu"><button role="menuitem" data-act="m-info" data-t="${te}">${ic('info', 16)}Layer Info</button><button role="menuitem" data-act="m-edit" data-t="${te}">${ic('pencil', 16)}Edit Layer</button><button role="menuitem" data-act="m-bookmark" data-t="${te}">${ic('bookmark', 16)}${bm ? 'Remove Bookmark' : 'Bookmark'}</button>${pro() ? `<button role="menuitem" data-act="m-group" data-t="${te}">${ic('plus', 16)}Add to Group</button>` : ''}<hr><button role="menuitem" class="danger" data-act="m-remove" data-t="${te}">${ic('minusCircle', 16)}Remove Layer</button></div>`, rect, 'side');
  }
  const names = Object.keys(S.groups), te = esc(t);
  showPop(`<div class="hl-menu wide"><div class="hl-pop-t">Add to group</div>${names.map(g => `<button class="${inGroup(g, t) ? 'is-member' : ''}" data-act="grp-toggle" data-t="${te}" data-g="${esc(g)}">${ic('check', 14)}${esc(g)}</button>`).join('')}
    <div class="hl-new"><input class="hl-input" id="hl-grp-name" placeholder="New group name" maxlength="40" aria-label="New group name"><button class="hl-pill sm" data-act="grp-new" data-t="${te}">Create</button></div></div>`, rect, U.pop.mode || 'below');
}
const inGroup = (g, t) => (S.groups[g] || []).includes(t);

function dialog({ title, text, input, value, ok = 'OK', danger }) {
  const modal = $('#hl-modal');
  return new Promise(res => {
    modal.innerHTML = `<div class="hl-dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${input ? `<input class="hl-input" value="${esc(value || '')}" placeholder="${esc(input)}" maxlength="40">` : ''}<div class="hl-dlg-act"><button class="hl-pill ghost" data-d="0">Cancel</button><button class="hl-pill ${danger ? 'danger' : ''}" data-d="1">${esc(ok)}</button></div></div>`;
    modal.hidden = false;
    const inp = $('input', modal);
    (inp || $('[data-d="1"]', modal)).focus();
    if (inp) inp.select();
    const done = v => { modal.hidden = true; modal.innerHTML = ''; modal.onclick = modal.onkeydown = null; res(v); };
    const val = () => (inp ? inp.value.trim() || null : true);
    modal.onclick = e => { const d = e.target.closest('[data-d]'); if (d) done(d.dataset.d === '1' ? val() : null); else if (e.target === modal) done(null); };
    modal.onkeydown = e => { if (e.key === 'Enter') done(val()); if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
  });
}
let toastT;
function toast(msg) {
  const el = $('#hl-toast'); el.textContent = msg; el.classList.add('is-on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('is-on'), 2200);
}

/* ---------- navigation ---------- */
function openView(v) { U.view = v; renderAll(); }
function openLayer(t, tab) { U.view = 'layer'; U.layer = t; U.tab = tab || 'info'; U.preset = 'Default'; closePop(); renderAll(); }

const ACT = {
  master: () => { const ls = sel(), any = ls.some(l => l.visible); ls.forEach(l => M().setRootLayersProps(l.id, !any, false)); M().refreshScreen(); cache = null; },
  clear: async () => {
    if (!S.selected.length) return;
    if (!(await dialog({ title: 'Clear selected layers?', text: `This removes all ${S.selected.length} layers from the map and the list. Bookmarks and groups are kept.`, ok: 'Clear layers', danger: true }))) return;
    sel().forEach(l => M().setRootLayersProps(l.id, false, false)); M().refreshScreen(); cache = null;
    S.selected = []; save(); renderAll();
  },
  'open-view': t => openView(t),
  'close-side': () => { U.view = null; closePop(); renderSide(); },
  tab: t => { if (U.view === 'layer') { U.tab = t; } else { U.view = t; } renderAll(); },
  cat: t => { U.cat = t; renderCatalogue(); },
  vis: t => { const l = find(t); if (l) setVis(l, !l.visible); },
  more: (t, g, b) => { const r = $('#hl-list').getBoundingClientRect(), br = b.getBoundingClientRect(); U.pop = { type: 'menu', t, rect: { right: r.right, top: br.top } }; renderPop(); },
  'm-info': t => openLayer(t, 'info'),
  'm-edit': t => openLayer(t, 'edit'),
  'm-bookmark': t => { toggleBookmark(t); closePop(); },
  'm-group': t => { const p = U.pop; U.pop = { type: 'group', t, rect: p.rect, mode: 'side' }; renderPop(); },
  'm-remove': t => { closePop(); removeLayer(t); },
  'toggle-layer': t => (S.selected.includes(t) ? removeLayer(t) : add(t)),
  bookmark: t => toggleBookmark(t),
  'group-pop': (t, g, b) => { U.pop = { type: 'group', t, rect: b.getBoundingClientRect() }; renderPop(); },
  'grp-toggle': (t, g) => toggleInGroup(g, t),
  'grp-new': t => { const n = uniqueName($('#hl-grp-name').value); S.groups[n] = [t]; save(); toast(`Added to “${n}”`); closePop(); },
  'g-new': async () => { const n = await dialog({ title: 'New group', input: 'Group name', ok: 'Create group' }); if (n && n !== true) { S.groups[uniqueName(n)] = []; save(); } },
  'g-rename': async (t, g) => { const n = await dialog({ title: 'Rename group', input: 'Group name', value: g, ok: 'Save name' }); if (n && n !== g) { const arr = S.groups[g]; delete S.groups[g]; S.groups[uniqueName(n)] = arr; save(); renderAll(); } },
  'g-del': async (t, g) => { if (await dialog({ title: `Delete “${g}”?`, text: 'The layers stay in the catalogue and on the map.', ok: 'Delete group', danger: true })) { delete S.groups[g]; save(); renderAll(); } },
  'g-add-all': (t, g) => (S.groups[g] || []).forEach(x => { if (!S.selected.includes(x)) add(x); }),
  ungroup: (t, g) => toggleInGroup(g, t),
  preset: t => {
    const l = find(U.layer); if (!l) return;
    const cur = readStyle(l); U.preset = t;
    applyStyle(l, t === 'Default' ? { ...ORIG[l.title] } : t === 'Pre 1' ? { ...cur, sat: 0, inv: 0, hue: 0 } : { ...cur, sat: 100, inv: 100, hue: 180 });
    renderEdit(l);
  },
  density: t => { S.density = t === 'pro' ? 'pro' : 'relaxed'; closePop(); save(); },
  share: () => { try { M().getBasicPermanentLink(true); toast('Link to this layer selection copied'); } catch (e) { toast('Could not copy the link'); } },
  'zoom-in': () => M().zoomup(),
  'zoom-out': () => M().zoomdown(),
  gps: () => M().gps(),
  'base-toggle': () => { $('#hl-base').classList.toggle('is-open'); renderBase(); },
  'base-pick': t => {
    props().filter(isBase).forEach(b => M().setRootLayersProps(b.id, b.title === t, false));
    M().refreshScreen(); cache = null; $('#hl-base').classList.remove('is-open');
  }
};

/* ---------- build + events ---------- */
function build() {
  root = document.createElement('div');
  root.id = 'hl-root';
  root.innerHTML = `
  <aside id="hl-side" hidden aria-label="Layer panel"><header class="hl-side-h"><nav id="hl-tabs" class="hl-tabs"></nav><button class="hl-ib" data-act="close-side" aria-label="Close panel">${ic('x', 18)}</button></header>
    <div id="hl-side-body"></div>
    <div id="hl-layer-view" hidden><div id="hl-info" class="hl-scroll"><div id="hl-info-meta"></div><div id="hl-lsui-mount"></div></div><div id="hl-edit" class="hl-scroll" hidden></div></div></aside>
  <aside id="hl-list" aria-label="Selected layers"><div id="hl-list-head" class="hl-list-h"></div><div id="hl-rows" class="hl-scroll"></div>
    <div class="hl-list-f"><button class="hl-pill full" data-act="open-view" data-t="catalogue">Layer Catalogue</button><button class="hl-pill full ghost" data-act="share">Share layer selection</button>
    <div class="hl-seg" role="group" aria-label="Interface mode"><button data-act="density" data-t="relaxed" aria-pressed="true">Beginner</button><button data-act="density" data-t="pro" aria-pressed="false">Pro</button></div></div></aside>
  <div id="hl-pop" hidden></div><div id="hl-modal" class="hl-modal" hidden></div><div id="hl-toast" role="status" aria-live="polite"></div>
  <div id="hl-zoom"><div class="hl-zgroup"><button data-act="zoom-in" aria-label="Zoom in">${ic('plus', 18)}</button><button data-act="zoom-out" aria-label="Zoom out">${ic('minus', 18)}</button></div><button class="hl-zsolo" data-act="gps" aria-label="Show my location">${ic('locate', 18)}</button></div>
  <div id="hl-base"></div>`;
  document.body.appendChild(root);
  pop = $('#hl-pop');
  // keep the library's layer-specific controller UI alive (iframes must not be re-created), now inside Layer Info
  const lsui = document.getElementById('layerSpecificUI');
  if (lsui) $('#hl-lsui-mount').appendChild(lsui);

  root.addEventListener('click', e => {
    cache = null;
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const fn = ACT[b.dataset.act];
    if (!fn) return;
    Promise.resolve(fn(b.dataset.t, b.dataset.g, b, e)).then(() => { cache = null; renderAll(); });
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'hl-cat-q') { U.q = t.value; renderResults(); return; }
    if (t.dataset && t.dataset.s) {
      const l = find(U.layer); if (!l) return;
      const s = { ...readStyle(l), [t.dataset.s]: Number(t.value) };
      U.preset = '';
      applyStyle(l, s);
      const def = SLIDERS.find(x => x[0] === t.dataset.s);
      t.style.setProperty('--v', (t.value - def[2]) / (def[3] - def[2]) * 100 + '%');
      $(`output[data-o="${def[0]}"]`, root).textContent = t.value + def[4];
    }
  });
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'hl-grp-name') $('[data-act="grp-new"]', pop).click(); });
  document.addEventListener('pointerdown', e => {
    if (!pop.hidden && !pop.contains(e.target)) closePop();
    const base = $('#hl-base');
    if (base.classList.contains('is-open') && !base.contains(e.target)) { base.classList.remove('is-open'); renderBase(); }
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!pop.hidden) closePop(); else if (U.view) ACT['close-side'](); } });

  // drag to reorder (grip handle only)
  const rows = $('#hl-rows');
  rows.addEventListener('pointerdown', e => { const g = e.target.closest('[data-grip]'); if (g && pro()) g.closest('.hl-row').draggable = true; });
  rows.addEventListener('dragstart', e => { const r = e.target.closest('.hl-row'); if (!r) return; drag = r.dataset.t; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', drag); r.classList.add('is-drag'); });
  rows.addEventListener('dragover', e => {
    const r = e.target.closest('.hl-row'); if (!drag || !r) return;
    e.preventDefault();
    rows.querySelectorAll('.drop-before,.drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after'));
    const after = e.clientY > r.getBoundingClientRect().top + r.offsetHeight / 2;
    r.classList.add(after ? 'drop-after' : 'drop-before'); r.dataset.after = after ? '1' : '';
  });
  rows.addEventListener('drop', e => {
    const r = e.target.closest('.hl-row'); if (!drag || !r) return;
    e.preventDefault();
    const to = r.dataset.t; if (to === drag) return;
    const arr = S.selected.filter(x => x !== drag);
    arr.splice(arr.indexOf(to) + (r.dataset.after ? 1 : 0), 0, drag);
    S.selected = arr; save(); applyOrder();
  });
  rows.addEventListener('dragend', () => { drag = null; rows.querySelectorAll('.hl-row').forEach(r => { r.draggable = false; r.classList.remove('is-drag', 'drop-before', 'drop-after'); }); cache = null; renderList(); });
}

function init() {
  const valid = new Set(props().map(l => l.title));
  S.selected = S.selected.filter(t => valid.has(t));
  S.bookmarks = S.bookmarks.filter(t => valid.has(t));
  Object.keys(S.groups).forEach(g => { S.groups[g] = S.groups[g].filter(t => valid.has(t)); });
  // restore last session's layers, then pick up anything already visible
  S.selected.forEach(t => M().setRootLayersProps(find(t).id, true, false));
  catalog().filter(l => l.visible).reverse().forEach(l => { if (!S.selected.includes(l.title)) S.selected.push(l.title); });
  M().refreshScreen(); cache = null;
  build(); renderAll();
  // keep in sync with changes made outside this UI (permalinks, layer web apps)
  let sig = '';
  setInterval(() => {
    cache = null;
    catalog().filter(l => l.visible && !S.selected.includes(l.title)).forEach(l => S.selected.unshift(l.title));
    const s = sel().map(l => l.title + l.visible).join('|') + '#' + props().filter(b => isBase(b) && b.visible).map(b => b.title).join('|');
    if (s !== sig) { sig = s; save(); if (!document.activeElement || document.activeElement.type !== 'range') renderAll(); }
  }, 1200);
}

const wait = setInterval(() => {
  try { if (M() && M().getRootLayersProps && M().getRootLayersProps().length) { clearInterval(wait); init(); } } catch (e) { /* map still loading */ }
}, 300);
})();
