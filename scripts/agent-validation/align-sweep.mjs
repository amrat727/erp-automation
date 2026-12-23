// READ-ONLY: column alignment of every list screen. For each column: header label edges vs the values' edges (first 6 rows),
// text-align of header vs cells, amounts not right-aligned. Writes scratch/agt23/align.json + shots of flagged screens.
import { session } from './lib.mjs';
import fs from 'fs';
const screens = [...JSON.parse(fs.readFileSync('reports/Tooltip-Map/screens.json', 'utf8')), ...(fs.existsSync('reports/Audit-History/extra-screens-23dec.json') ? JSON.parse(fs.readFileSync('reports/Audit-History/extra-screens-23dec.json', 'utf8')).map(u => ({ group: 'New', name: u, url: u })) : [])];
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null; const W = +(process.env.W || 1500);
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: W, height: 1000 });
const OUTF = `scratch/agt23/align-${W}.json`; const out = (fs.existsSync(OUTF) ? JSON.parse(fs.readFileSync(OUTF, "utf8")) : []).filter(r => !r.error); const done = new Set(out.map(r => r.url));
for (const s of screens) { if (ONLY && !ONLY.test(s.url)) continue; if (done.has(s.url)) continue;
  const r = { group: s.group, name: s.name, url: s.url };
  try {
    await page.goto(s.url); await page.locator('main tbody tr, main [role=row] [role=gridcell]').filter({ visible: true }).first().waitFor({ timeout: 60000 }).catch(() => {}); await page.waitForTimeout(2500);
    r.cols = await page.evaluate(() => {
      const rect = n => { const g = document.createRange(); g.selectNodeContents(n); const b = g.getBoundingClientRect(); return b; };
      const textBox = el => { // edges of visible text only (no icons / avatars)
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: t => t.textContent.trim() && t.parentElement.offsetParent !== null && !t.parentElement.closest('svg, .MuiAvatar-root, [class*=Avatar]') ? 1 : 3 });
        let L = 1e9, R = -1e9, n; while ((n = w.nextNode())) { const b = rect(n); if (b.width) { L = Math.min(L, b.left); R = Math.max(R, b.right); } } return L < 1e9 ? { L, R } : null; };
      const blockBox = el => { let L = 1e9, R = -1e9; for (const c of el.querySelectorAll('*')) { if (c.children.length) continue; const b = c.getBoundingClientRect(); if (b.width && b.height && getComputedStyle(c).visibility !== 'hidden') { L = Math.min(L, b.left); R = Math.max(R, b.right); } } const t = textBox(el); if (t) { L = Math.min(L, t.L); R = Math.max(R, t.R); } return L < 1e9 ? { L, R } : null; };
      const table = [...document.querySelectorAll('main table')].find(t => t.offsetParent && t.querySelector('tbody tr td'));
      let heads, rows;
      if (table) { heads = [...table.querySelectorAll('thead tr:first-child th')]; rows = [...table.querySelectorAll('tbody tr')].filter(tr => tr.children.length >= heads.length - 1).slice(0, 6).map(tr => [...tr.children]); }
      else { const g = document.querySelector('main [role=grid]'); if (!g) return null; heads = [...g.querySelectorAll('[role=columnheader]')]; rows = [...g.querySelectorAll('[role=row]')].filter(x => x.querySelector('[role=gridcell]')).slice(0, 6).map(x => [...x.querySelectorAll('[role=gridcell]')]); }
      return heads.map((h, i) => { const label = h.innerText.trim().split('\n')[0]; if (!label) return null;
        const ht = textBox(h), hb = blockBox(h); const cells = rows.map(rw => rw[i]).filter(c => c && c.innerText.trim());
        if (!cells.length || !ht) return { label, empty: true };
        const ct = cells.map(textBox).filter(Boolean), cb = cells.map(blockBox).filter(Boolean);
        const med = a => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
        const cL = med(ct.map(b => b.L)), cR = med(ct.map(b => b.R)), cbL = med(cb.map(b => b.L));
        const sample = cells[0].innerText.trim().replace(/\s+/g, ' ').slice(0, 40);
        const amount = cells.every(c => /^\(?([A-Z]{3}|[$€£₹])?[\s\u2060]*-?[\d,]*\d\.\d{2}\)?(\s*[A-Z]{3})?$/.test(c.innerText.trim().replace(/[\s\u2060]+/g, ' ')));
        return { label, sample, hAlign: getComputedStyle(h).textAlign, cAlign: getComputedStyle(cells[0]).textAlign,
          hTextL: Math.round(ht.L), hTextR: Math.round(ht.R), hBlockL: Math.round(hb.L), cTextL: Math.round(cL), cTextR: Math.round(cR), cBlockL: Math.round(cbL), amount };
      }).filter(Boolean);
    });
    if (!r.cols) { r.noTable = true; out.push(r); continue; }
    r.flags = [];
    for (const c of r.cols) { if (c.empty) continue;
      const rightOk = Math.abs(c.hTextR - c.cTextR) <= 6;
      if (c.amount) { if (!rightOk) r.flags.push({ kind: 'amount', col: c.label, msg: `${c.label}: amounts ("${c.sample}") are not right-aligned under the header - header ends at ${c.hTextR}px, amounts end at ${c.cTextR}px` }); continue; }
      const textOff = c.cTextL - c.hTextL, edgeOff = c.cBlockL - c.hBlockL;
      if (Math.abs(textOff) > 6) r.flags.push({ kind: Math.abs(edgeOff) > 6 ? 'edge' : 'text', col: c.label, textOff, edgeOff, msg: `${c.label}: header text starts at ${c.hTextL}px, values ("${c.sample}") at ${c.cTextL}px (${textOff > 0 ? '+' : ''}${textOff}px)` });
    }
    if (r.flags.length) await page.screenshot({ path: `reports/UI-Consistency/alignment-shots/${s.url.replace(/\W+/g, '_').replace(/^_/, '')}-${W}.png` });
    if (/login/.test(page.url())) { r.error = 'session expired'; out.push(r); fs.writeFileSync(OUTF, JSON.stringify(out, null, 1)); console.log('SESSION EXPIRED - stop'); break; }
  } catch (e) { r.error = String(e).slice(0, 200); if (/login/.test(page.url() + r.error)) { out.push(r); fs.writeFileSync(OUTF, JSON.stringify(out, null, 1)); console.log('SESSION EXPIRED - stop'); break; } }
  out.push(r); fs.writeFileSync(`scratch/agt23/align-${W}.json`, JSON.stringify(out, null, 1));
  console.log(`${s.url} ${r.noTable ? 'no table' : r.error ? 'ERR' : (r.flags || []).map(f => f.kind[0] + ':' + f.col + '(' + (f.textOff ?? '') + ')').join(' ') || 'ok'}`);
}
await browser.close();
