// Browser-side UI check (read only): tables (column widths, header vs cell alignment, cut-off text), cut text anywhere, horizontal scroll.
export const inspect = () => {
  const vw = innerWidth, vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const txt = el => (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const out = { vw, hscroll: document.documentElement.scrollWidth > vw + 2, tables: [], cut: [] };
  for (const t of [...document.querySelectorAll('table')].filter(vis)) {
    const ths = [...t.querySelectorAll('thead th')].filter(vis); if (!ths.length) continue;
    const rows = [...t.querySelectorAll('tbody tr')].filter(r => vis(r) && r.children.length === ths.length).slice(0, 8);
    const tw = t.getBoundingClientRect().width, cont = t.parentElement.getBoundingClientRect().width;
    const cols = ths.map((th, i) => {
      const r = th.getBoundingClientRect(), cells = rows.map(rw => rw.children[i]);
      const hAlign = getComputedStyle(th).textAlign, cAligns = [...new Set(cells.map(c => getComputedStyle(c).textAlign))];
      const maxContent = Math.max(0, ...cells.map(c => { const s = c.firstElementChild || c; return s.scrollWidth; }));
      const cutCells = cells.filter(c => [c, ...c.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible')).map(txt);
      const headCut = [th, ...th.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible');
      const usedText = Math.max(th.querySelector('span,div')?.scrollWidth || 0, ...cells.map(c => { const rg = document.createRange(); rg.selectNodeContents(c); return rg.getBoundingClientRect().width; }));
      return { h: txt(th) || '(blank)', w: Math.round(r.width), pct: Math.round(100 * r.width / tw), used: Math.round(usedText), hAlign, cAligns: cAligns.join('/'), headCut, cutCells: cutCells.slice(0, 3), maxContent };
    });
    out.tables.push({ head: ths.map(txt).join(' | ').slice(0, 300), width: Math.round(tw), container: Math.round(cont), rows: rows.length, overflow: t.scrollWidth > cont + 2, cols });
  }
  for (const el of [...document.querySelectorAll('main *, [role=dialog] *, body > div *')].filter(e => e.childElementCount === 0 && (e.textContent || '').trim() && vis(e))) {
    const s = getComputedStyle(el); if (el.closest('table')) continue;
    if (el.scrollWidth > el.clientWidth + 2 && s.overflow !== 'visible') out.cut.push((s.textOverflow === 'ellipsis' ? '[…] ' : '') + (el.closest('[title]') ? '[title] ' : '') + el.textContent.trim().slice(0, 60));
  }
  out.cut = [...new Set(out.cut)].slice(0, 40); return out;
};
// summary of suspicious things
export const flags = r => { const f = []; if (r.hscroll) f.push('page scrolls sideways');
  for (const t of r.tables) { if (t.overflow) f.push(`table [${t.head.slice(0, 60)}] wider than its box (${t.width}>${t.container})`);
    for (const c of t.cols) { if (t.rows && c.w > 3 * Math.max(c.used, 40) && c.w > 260) f.push(`col "${c.h}" ${c.w}px wide for ${c.used}px of text`);
      if (c.headCut) f.push(`header "${c.h}" cut (${c.w}px)`); if (c.cutCells.length) f.push(`col "${c.h}" ${c.w}px cuts: ${c.cutCells.join(' ; ')}`);
      if (t.rows && c.cAligns && !c.cAligns.split('/').includes(c.hAlign) && !(c.hAlign === 'start' && c.cAligns === 'left') && !(c.hAlign === 'left' && c.cAligns === 'start')) f.push(`col "${c.h}" header ${c.hAlign} but cells ${c.cAligns}`); } }
  for (const c of r.cut) if (!/^\[…\] \[title\]/.test(c)) f.push('cut: ' + c); return f; };
