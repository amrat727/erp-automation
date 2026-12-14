// 14 Dec 2026 (READ-ONLY, DMC): open EVERY screen of reports/tooltip-map/screens.json (+ record pages), find every "Audit history" button
// (list toolbar, record header, row menus), open it and record: entry count, tabs, who / when / what, old -> new values, raw JSON / ids /
// "undefined" / "Invalid Date", and layout problems (text spilling out, horizontal scroll, cut-off cells). Saves are BLOCKED (probe-lib).
// Output: reports/Audit-History/crawl.json + screenshots in reports/Audit-History/shots/.
// Usage: node scripts/probes/audit-history-crawl.mjs [fromIndex] [toIndex]
import fs from 'fs';
import { open, text } from '../lib/probe-lib.mjs';
const OUT = 'reports/Audit-History'; fs.mkdirSync(OUT + '/shots', { recursive: true });
const screens = JSON.parse(fs.readFileSync('reports/tooltip-map/screens.json', 'utf-8'));
// record pages (audit of ONE record): the ones with an audit icon in their header
const records = [
  { group: 'Record', name: 'Supplier 548 Arabian Oryx', url: '/suppliers/548/overview' },
  { group: 'Record', name: 'Supplier 548 contacts', url: '/suppliers/548/contacts' },
  { group: 'Record', name: 'Supplier 548 financials', url: '/suppliers/548/financials' },
  { group: 'Record', name: 'Supplier 548 content', url: '/suppliers/548/content' },
  { group: 'Record', name: 'Supplier 409 products', url: '/suppliers/409/products' },
  { group: 'Record', name: 'Reservation 000470', url: '/reservations?search=000470', openRow: '000470' },
  { group: 'Record', name: 'Agent Corniche', url: '/agents', openRow: 'Corniche' },
  { group: 'Record', name: 'Contract 195', url: '/contracts', openRow: 'Al Bahar' },
];
const from = Number(process.argv[2] || 0), to = Number(process.argv[3] || 999);
const all = [...screens, ...records].slice(from, to);
const prev = fs.existsSync(OUT + '/crawl.json') ? JSON.parse(fs.readFileSync(OUT + '/crawl.json', 'utf-8')) : {};
const log = []; const { browser, page } = await open({ log });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const AUDIT = /audit\s*history|^history$|^audit$/i;

async function layout(dlg) {   // elements whose text is wider than their box, and horizontal scroll on the dialog
  return dlg.evaluate(d => {
    const bad = [];
    for (const el of d.querySelectorAll('*')) {
      if (!el.children.length && el.textContent.trim() && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' && getComputedStyle(el).textOverflow !== 'ellipsis')
        bad.push(`cut: "${el.textContent.trim().slice(0, 60)}" (${el.scrollWidth}>${el.clientWidth})`);
      const r = el.getBoundingClientRect(), p = d.getBoundingClientRect();
      if (el.children.length === 0 && el.textContent.trim() && r.width && (r.right > p.right + 2 || r.left < p.left - 2)) bad.push(`outside dialog: "${el.textContent.trim().slice(0, 60)}"`);
    }
    return { hScroll: d.scrollWidth > d.clientWidth + 2, w: d.clientWidth, h: d.clientHeight, bad: [...new Set(bad)].slice(0, 15) };
  });
}
function smells(t) {
  const s = [];
  if (/\{\s*"|\[\s*\{|":\s*"/.test(t)) s.push('raw JSON');
  if (/\bundefined\b/.test(t)) s.push('"undefined"');
  if (/\bnull\b/.test(t)) s.push('"null"');
  if (/Invalid Date|NaN/.test(t)) s.push('Invalid Date / NaN');
  if (/\b\w*Id\b\s*[:=]?\s*\d+/.test(t)) s.push('internal id field (xxxId)');
  if (/\b[A-Z][a-z]+[A-Z]\w+\b/.test(t)) s.push('code-style names: ' + [...new Set(t.match(/\b[A-Z][a-z]+(?:[A-Z][a-z]+)+\b/g) || [])].slice(0, 8).join(', '));
  if (/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)) s.push('raw ISO timestamp');
  if (/\bby\s*(?:$|\n)|Unknown user|System\b/i.test(t)) s.push('missing / unknown user?');
  return s;
}

for (const sc of all) {
  const key = sc.url + (sc.openRow ? '#' + sc.openRow : '');
  const res = { group: sc.group, name: sc.name, url: sc.url, buttons: [], dialogs: [] };
  try {
    await page.goto(sc.url); await page.waitForTimeout(9000);
    if (sc.openRow) { const row = page.locator('main tbody tr', { hasText: sc.openRow }).first(); if (await row.count()) { await row.click(); await page.waitForTimeout(7000); res.url = page.url(); } else res.note = 'row not found: ' + sc.openRow; }
    // every visible control whose text / aria-label / title says audit or history
    const ctrls = page.locator('button:visible, a:visible, [role=menuitem]:visible').filter({ hasText: AUDIT })
      .or(page.locator('button[aria-label*="udit" i]:visible, button[title*="udit" i]:visible, button[aria-label*="istory" i]:visible, button[title*="istory" i]:visible'));
    const n = await ctrls.count();
    res.buttons = await ctrls.evaluateAll(b => b.map(x => (x.innerText || x.getAttribute('aria-label') || x.getAttribute('title') || '').trim()));
    for (let i = 0; i < n; i++) {
      const d = { button: res.buttons[i] };
      await ctrls.nth(i).click(); await page.waitForTimeout(6000);
      const dlg = page.locator('[role=dialog]:visible, aside:visible, [data-state=open]:visible').filter({ hasText: /audit|history|change/i }).last();
      if (!(await dlg.count())) { d.error = 'nothing opened'; res.dialogs.push(d); continue; }
      const t = (await dlg.innerText()).replace(/[ \t​]+/g, ' ');
      d.text = t.slice(0, 4000); d.length = t.length;
      d.count = (t.match(/(\d+)\s+changes?/i) || [])[1] ?? null;
      d.tabs = await dlg.getByRole('tab').allInnerTexts().catch(() => []);
      d.empty = /no (changes|history|records|audit)|nothing (to show|yet)/i.test(t);
      d.smells = smells(t);
      d.layout = await layout(dlg);
      d.shot = `shots/${slug(sc.name)}-${i}.png`; await dlg.screenshot({ path: `${OUT}/${d.shot}` }).catch(async () => page.screenshot({ path: `${OUT}/${d.shot}` }));
      // expand the first entry (old -> new values) if it can be opened
      const first = dlg.locator('button[aria-expanded=false], [role=row], li, details summary').filter({ hasText: /updated|created|deleted|changed|deactivated/i }).first();
      if (await first.count()) {
        await first.click().catch(() => {}); await page.waitForTimeout(2500);
        const t2 = (await dlg.innerText()).replace(/[ \t​]+/g, ' ');
        d.expanded = t2.length > t.length ? t2.slice(0, 4000) : null;
        if (d.expanded) { d.expandedSmells = smells(t2); d.expandedLayout = await layout(dlg); d.shot2 = `shots/${slug(sc.name)}-${i}-open.png`; await dlg.screenshot({ path: `${OUT}/${d.shot2}` }).catch(() => {}); }
      }
      // scroll to the bottom: does it page / load more?
      d.footer = (t.match(/(page \d+ of \d+|showing [^\n]{0,40}|load more)/i) || [])[0] ?? null;
      res.dialogs.push(d);
      await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
      if (await page.locator('[role=dialog]:visible').count()) { await page.locator('[role=dialog]:visible button[aria-label*="lose" i]').first().click().catch(() => {}); await page.waitForTimeout(1000); }
    }
  } catch (e) { res.error = String(e.message).slice(0, 300); }
  prev[key] = res; fs.writeFileSync(OUT + '/crawl.json', JSON.stringify(prev, null, 1));
  console.log(`${sc.name.padEnd(28)} buttons ${res.buttons.length} ${res.dialogs.map(d => `[${d.count ?? '?'} ch, ${d.smells?.length ?? 0} smells, ${d.layout?.bad?.length ?? 0} layout${d.error ? ' ' + d.error : ''}]`).join(' ')} ${res.error || res.note || ''}`);
}
console.log('BLOCKED WRITES:', log.filter(x => /BLOCKED/.test(x)).length); await browser.close();
