/* poiCard.js: replaces the modal popup for clickable map features with a small
 * card anchored above the clicked point. Shows the same information as the
 * original customShowPoiProperty.js (layer/title, attributes, link, lat/lng),
 * and reuses its getHTMLval() / getFormattedRange() helpers. */
(function () {
'use strict';
let pt = { x: innerWidth / 2, y: innerHeight / 2 }, card = null;
const track = e => { pt = { x: e.clientX, y: e.clientY }; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function close() { if (card) card.remove(); card = null; }
document.addEventListener('pointerdown', e => { track(e); if (card && !card.contains(e.target)) close(); }, true);
document.addEventListener('pointerup', track, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

function show(target) {
  const root = target.ownerDocument.firstChild;
  const schema = root.getAttribute && root.getAttribute('property') ? root.getAttribute('property').split(',') : null;
  const rows = [];
  const layer = target.getAttribute('data-layername');
  const title = target.getAttribute('data-title') || layer || 'Details';

  if (target.getAttribute('content')) {
    const data = svgMap.parseEscapedCsvLine(target.getAttribute('content'));
    data.forEach((v, i) => rows.push([schema && schema.length === data.length ? schema[i] : i, getHTMLval(v === '' ? '--' : v)]));
  } else {
    Array.from(target.attributes).forEach(a => rows.push([a.nodeName, esc(a.value)]));
  }
  const link = svgMap.getHyperLink(target);
  if (link) rows.push(['link', `<a href="${esc(link.href)}" target="_blank" rel="noopener">${esc(link.href)}</a>`]);
  if (target.getAttribute('lat')) {
    rows.push(['latitude', getFormattedRange(target.getAttribute('lat'))]);
    rows.push(['longitude', getFormattedRange(target.getAttribute('lng'))]);
  }

  close();
  card = document.createElement('div');
  card.className = 'hl-poi';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', title);
  card.innerHTML = `<button class="hl-poi-x" aria-label="Close">\u00d7</button>
    <div class="hl-poi-t">${esc(title)}</div>${layer && layer !== title ? `<div class="hl-poi-l">${esc(layer)}</div>` : ''}
    <dl class="hl-poi-rows">${rows.map(r => `<dt>${esc(r[0])}</dt><dd>${r[1]}</dd>`).join('')}</dl><span class="hl-poi-tail"></span>`;
  card.querySelector('.hl-poi-x').onclick = close;
  document.body.appendChild(card);

  const w = card.offsetWidth, h = card.offsetHeight;
  const left = Math.min(Math.max(pt.x, w / 2 + 8), innerWidth - w / 2 - 8);
  const below = pt.y - h - 18 < 8;           // not enough room above: flip under the point
  card.classList.toggle('is-below', below);
  card.style.left = left + 'px';
  card.style.top = (below ? pt.y + 18 : pt.y - 14) + 'px';
  card.style.setProperty('--tx', pt.x - left + 'px');
}
addEventListener('load', () => { svgMap.setShowPoiProperty(show); });
})();
