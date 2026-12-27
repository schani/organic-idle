// The album: a folding book of every sheet pulled.
import { YEAR, DAY } from './sim.js';
import { MOMENTS, SERIES, LANDS, nameOf, caption, kanjiNumber } from './names.js';
import { hourName, seasonOf } from './inks.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const $ = (id) => document.getElementById(id);
const phase = (t, n) => (((t % n) + n) % n) / n;
const RATIO = 1.42, ORDER = Object.keys(SERIES);
const titled = (rec) => { const p = phase(rec.t, DAY); return caption(rec, p > 0.42 && p < 0.68); };

export function createBook(h, view, sound) {
  const book = $('book'), frame = $('frame'), thumbs = new Map();
  let only = null, shown = null, rare = false;

  // Title slip, name slip, number and seal, drawn onto the sheet itself.
  function mount(rec, W, soon) {
    const H = Math.round(W * RATIO), c = view.print(rec, W, H, soon && ((c) => letter(c, rec, W, H))); if (!soon) letter(c, rec, W, H);
    return c;
  }
  function letter(c, rec, W, H) {
    const g = c.getContext('2d'), u = W / 420;
    const m = W * 0.045 + 9 * u, cap = titled(rec), name = nameOf(rec.form, rec.mod);
    const column = (text, x, y, size, col) => { g.font = `${size}px Yuji, serif`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; [...text].forEach((ch, i) => g.fillText(ch, x, y + size * (0.55 + i * 1.06))); return size * 1.06 * text.length; };
    const left = c.side > 0, a = 21 * u, b = 15 * u, wa = a * 1.42, wb = b * 1.5, ha = a * 1.06 * cap.ji.length + a * 0.55, hb = b * 1.06 * name.kanji.length + b * 0.6;
    const x0 = left ? m : W - m - wa - wb, y0 = m;
    const gr = g.createLinearGradient(0, y0, 0, y0 + ha); gr.addColorStop(0, '#a8301f'); gr.addColorStop(1, '#cd5c3d');
    g.lineWidth = 0.9 * u; g.strokeStyle = '#2b2a33';
    g.fillStyle = gr; g.fillRect(x0 + wb, y0, wa, ha); g.strokeRect(x0 + wb, y0, wa, ha); g.fillStyle = '#f4ecd8'; g.fillRect(x0, y0, wb, hb); g.strokeRect(x0, y0, wb, hb);
    column(cap.ji, x0 + wb + wa / 2, y0 + a * 0.24, a, '#f8efdc'); column(name.kanji, x0 + wb / 2, y0 + b * 0.27, b, '#2b2a33');
    const s = 19 * u, sx = left ? m : W - m - s, sy = H - W * 0.05 - m - s * 1.2;
    g.fillStyle = '#b0382a'; g.fillRect(sx, sy, s, s); g.strokeStyle = '#f4ecd8'; g.lineWidth = 0.7 * u; g.strokeRect(sx + 1.6 * u, sy + 1.6 * u, s - 3.2 * u, s - 3.2 * u); column('森', sx + s / 2, sy + 1.2 * u, s * 0.74, '#f8efdc');
    g.fillStyle = '#4a4540'; g.font = `italic ${11.5 * u}px Grenze, serif`; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(`${cap.en}. ${name.en[0].toUpperCase() + name.en.slice(1)}`, W * 0.05, H - W * 0.034);
    g.textAlign = 'right'; g.font = `${11.5 * u}px Yuji, serif`; g.fillText(SERIES[rec.k] ? `揃物 ${kanjiNumber(ORDER.indexOf(rec.k) + 1)}` : `第${kanjiNumber(rec.n)}`, W * 0.95, H - W * 0.034);
  }

  const eye = new IntersectionObserver((es) => { for (const e of es) e.target.want = e.isIntersecting; }, { root: null, rootMargin: '0px 300px' });
  let queue = 0;
  function work() {
    queue = 0; if (!book.classList.contains('open')) return;
    const p = [...pages.children].find((q) => q.rec && q.want && !q.done);
    if (p) { p.done = true; const key = p.rec; let c = thumbs.get(key); if (!c) { c = mount(p.rec, Math.min(720, Math.round(p.firstChild.clientWidth * Math.min(2, devicePixelRatio))), true); thumbs.set(key, c); if (thumbs.size > 40) thumbs.delete(thumbs.keys().next().value); } p.firstChild.replaceWith(c); }
    queue = requestAnimationFrame(work);
  }

  const head = el('header'), tabs = [['画帖', 'Album'], ['揃物', 'Series']].map(([ji, en], i) => { const b = el('button', 'tab', `${ji}<em>${en}</em>`); b.onclick = () => { rare = !!i; only = null; fill(); }; head.append(b); return b; }), found = el('div', 'found'), close = el('button', 'close', '×'), pages = el('div'); pages.id = 'pages'; close.setAttribute('aria-label', 'Close'); close.onclick = () => shut();
  head.append(found, close); book.append(head, pages);
  function fill() {
    const all = h.sim.state.album, tally = h.sim.state.tally, got = h.sim.state.series; found.replaceChildren(); pages.replaceChildren(); eye.disconnect();
    tabs.forEach((b, i) => b.classList.toggle('on', !!i === rare)); tabs[1].lastChild.textContent = `Series ${Object.keys(got).length}/${ORDER.length}`;
    if (rare) { ORDER.forEach((k, i) => (got[k] ? leaf(got[k]) : pages.append(el('div', 'leaf blank', `<div><b>${kanjiNumber(i + 1)}</b><i>${SERIES[k][3]}</i></div>`)))); return begin(); }
    for (const [k, [ji, , en]] of Object.entries(MOMENTS)) {
      const n = tally[k] ?? 0, b = el('button', n ? (only === k ? 'on' : '') : 'no', n ? ji : '？'); b.title = n ? `${en}: ${n}` : 'Not yet seen'; if (n) b.onclick = () => { only = only === k ? null : k; fill(); }; found.append(b);
    }
    const list = all.filter((a) => !only || a.k === only).reverse();
    if (!list.length) pages.append(el('div', 'none', 'No sheets yet. The first is pulled when something worth drawing happens.'));
    list.forEach(leaf); begin();
  }
  function leaf(rec) { const p = el('div', 'leaf', `<canvas></canvas><p>${titled(rec).en}<i>${words(rec)}</i></p>`); p.rec = rec; p.onclick = () => enlarge(rec); pages.append(p); eye.observe(p); }
  function begin() { pages.scrollLeft = 0; if (!queue) queue = requestAnimationFrame(work); }
  const words = (rec) => { const se = seasonOf(phase(rec.t, YEAR)), ho = hourName(phase(rec.t, DAY)); return `${se.name}, ${ho.name}, year ${Math.max(1, Math.floor(rec.t / YEAR) + 1)}${rec.w && rec.w !== 'home' ? `, ${LANDS[rec.w].name}` : ''}`; };
  pages.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { pages.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

  function enlarge(rec) {
    shown = rec; const tall = Math.min(1000, innerHeight * 0.92), W = Math.min(1100, Math.round((innerWidth < 640 ? innerWidth * 0.86 : tall / RATIO) * Math.min(2, devicePixelRatio)));
    const c = mount(rec, W), cap = titled(rec), name = nameOf(rec.form, rec.mod);
    const side = el('aside', '', `<div class="ji">${cap.ji}</div><h2>${cap.en}</h2><p><i>${cap.reading}</i></p><p>${name.en[0].toUpperCase() + name.en.slice(1)} <span style="font-family:var(--jp)">${name.kanji}</span>, ${rec.top} shaku, ${rec.age} year${rec.age === 1 ? '' : 's'} old.</p><p>${words(rec)[0].toUpperCase() + words(rec).slice(1)}. ${SERIES[rec.k] ? `Series, number ${ORDER.indexOf(rec.k) + 1} of ${ORDER.length}.` : `Sheet ${rec.n}, state ${rec.no}.`}</p>`);
    const save = el('button', '', 'Save this sheet'); save.onclick = (e) => { e.stopPropagation(); c.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `hanga-${rec.n}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }); };
    side.append(save); const x = el('button', 'close', '×'); x.setAttribute('aria-label', 'Close'); x.onclick = () => frame.classList.remove('open');
    frame.replaceChildren(c, side, x); frame.classList.add('open'); sound.clack(1);
  }
  frame.addEventListener('click', (e) => { if (e.target === frame || e.target.tagName === 'CANVAS') frame.classList.remove('open'); });
  function step(d) { if (!shown || !frame.classList.contains('open')) { pages.scrollBy({ left: d * 500, behavior: 'smooth' }); return; } const a = SERIES[shown.k] ? ORDER.map((k) => h.sim.state.series[k]).filter(Boolean).reverse() : h.sim.state.album.filter((r) => !only || r.k === only), i = a.indexOf(shown) - d; if (a[i]) enlarge(a[i]); }
  function shut() { if (frame.classList.contains('open')) { frame.classList.remove('open'); return true; } const was = book.classList.contains('open'); book.classList.remove('open'); thumbs.clear(); setTimeout(() => { if (!book.classList.contains('open')) pages.replaceChildren(); }, 400); return was; }
  return { open(series = false) { only = null; rare = series; book.classList.add('open'); fill(); }, close: shut, isOpen: () => book.classList.contains('open') || frame.classList.contains('open'), mount, enlarge, step, titled };
}
