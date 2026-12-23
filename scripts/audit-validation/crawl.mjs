// 23 Dec 2026 (READ-ONLY, DMC): system-wide Audit History check.
// 1. Screens = every link in the ERP side menu (all groups opened) + reports/Tooltip-Map/screens.json (old list) + record pages of records made
//    in the last runs. 2. On each page: every Audit History / History control (text, aria-label, title or a history icon) and History tabs.
// 3. For each one: entry count, users, dates, raw values (JSON / ids / undefined / ISO / code names), old -> new shown, layout problems,
//    and for record pages whether today's changes (23 Dec 2026) are there. Saves are blocked (probe-lib).
// Output: reports/Audit-History/crawl-23dec.json + reports/Audit-History/shots-23dec/. Resumable: re-run skips finished keys (RESET=1 to redo).
//   node scripts/audit-validation/crawl.mjs
import fs from 'fs';
import { open } from '../lib/probe-lib.mjs';
const OUT = 'reports/Audit-History'; const SH = OUT + '/shots-23dec'; fs.mkdirSync(SH, { recursive: true });
const FILE = OUT + '/crawl-23dec.json';
const prev = !process.env.RESET && fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf-8')) : {};
const log = []; const { browser, page } = await open({ log });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const vis = l => l.filter({ visible: true });
const clean = s => s.replace(/[ \t\u200b\u2060]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
const save = () => fs.writeFileSync(FILE, JSON.stringify(prev, null, 1));
const TODAY = /23 Dec 2026/;

// ---- 1. screen list
const old = JSON.parse(fs.readFileSync('reports/Tooltip-Map/screens.json', 'utf-8'));
let menu = prev.__menu?.links;
if (!menu) {
  await page.goto('/dashboard'); await page.waitForTimeout(9000);
  for (let round = 0; round < 4; round++) { // open every collapsed menu group
    const closed = vis(page.locator('nav [aria-expanded=false], aside [aria-expanded=false]'));
    const n = await closed.count(); if (!n) break;
    for (let i = n - 1; i >= 0; i--) { await closed.nth(i).click().catch(() => {}); await page.waitForTimeout(500); }
  }
  menu = await page.locator('nav a[href], aside a[href]').evaluateAll(a => a.map(x => ({ name: x.innerText.trim().split('\n')[0], url: new URL(x.href).pathname })).filter(x => x.url && x.url !== '/'));
  prev.__menu = { links: menu }; save();
}
const seen = new Set(); const screens = [];
const extra = fs.existsSync('reports/Audit-History/extra-screens-23dec.json') ? JSON.parse(fs.readFileSync('reports/Audit-History/extra-screens-23dec.json', 'utf-8')).map(u => ({ group: 'New since 15 Dec', name: u, url: u })) : [];
for (const s of [...menu.map(m => ({ group: 'Menu', ...m })), ...old, ...extra]) { if (seen.has(s.url)) continue; seen.add(s.url); screens.push({ group: s.group, name: s.name || s.url, url: s.url }); }
const recs = [
  ...['overview', 'contacts', 'financials', 'access'].map(t => ({ name: `Agent 832 ${t}`, url: `/agents/832/${t}`, edit: true })),
  ...['overview', 'contacts', 'financials', 'content'].map(t => ({ name: `Supplier 548 ${t}`, url: `/suppliers/548/${t}`, edit: true })),
  ...[827, 828, 829, 830, 831, 833, 824, 825].map(id => ({ name: `Reservation ${id}`, url: `/reservations/${id}` })),
  ...[227, 228, 229, 230, 231, 232, 233].map(id => ({ name: `Quote ${id}`, url: `/quotes/${id}` })),
  ...[30, 31, 32, 36].map(id => ({ name: `Enquiry ${id}`, url: `/enquiries/${id}` })),
  ...[104, 105, 106].map(id => ({ name: `Package ${id}`, url: `/packages/${id}` })),
].map(r => ({ group: 'Record', ...r }));
const all = [...screens, ...recs];
console.log(`screens ${screens.length} (menu ${menu.length}, old ${old.length}) + records ${recs.length}`);

function smells(t) {
  const s = [];
  if (/\{\s*"|\[\s*\{|":\s*"/.test(t)) s.push('raw JSON');
  if (/\bundefined\b/.test(t)) s.push('"undefined"');
  if (/\bnull\b/.test(t)) s.push('"null"');
  if (/Invalid Date|\bNaN\b/.test(t)) s.push('Invalid Date / NaN');
  const ids = t.match(/\b[A-Z][a-z]+(?: [a-z]+)* (?:id|Id|ID)\b\s*\n?\s*\d+|\b\w+Id\b\s*\n?\s*\d+/g); if (ids) s.push('internal id: ' + [...new Set(ids.map(x => x.replace(/\s+/g, ' ')))].slice(0, 5).join(', '));
  const code = t.match(/\b[A-Z][a-z]+(?:[A-Z][a-z]+)+\b/g); if (code) s.push('code-style names: ' + [...new Set(code)].slice(0, 8).join(', '));
  if (/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)) s.push('raw ISO timestamp');
  if (/\/uploads\/|https?:\/\/\S+\.(png|jpe?g|pdf)|data:image|base64/i.test(t)) s.push('file path / URL / base64');
  if (/Unknown user|\bby\s*\n/i.test(t)) s.push('unknown user');
  if (/this record/i.test(t)) s.push('"this record" (no name)');
  return s;
}
async function layout(dlg) {
  return dlg.evaluate(d => { const bad = [];
    for (const el of d.querySelectorAll('*')) { if (el.children.length || !el.textContent.trim()) continue; const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis') bad.push(`cut: "${el.textContent.trim().slice(0, 50)}"`);
      const r = el.getBoundingClientRect(), p = d.getBoundingClientRect(); if (r.width && (r.right > p.right + 2 || r.left < p.left - 2)) bad.push(`outside: "${el.textContent.trim().slice(0, 50)}"`); }
    return { hScroll: d.scrollWidth > d.clientWidth + 2, bad: [...new Set(bad)].slice(0, 12) }; });
}
async function readDialog(dlg, key, i) {
  const d = {}; const t = clean(await dlg.innerText()); d.text = t.slice(0, 5000); d.count = +((t.match(/([\d,]+)\s+changes?/i) || [])[1] || '').replace(/,/g, '') || null;
  d.empty = /no (changes|history|records|audit)|nothing (to show|yet)|0 changes/i.test(t);
  d.users = [...new Set((t.match(/\n([A-Z][\w .'-]{1,30}) (?:created|updated|deleted|inactivated|activated|deactivated|changed|removed|added)\b/g) || []).map(x => x.trim().split(' ')[0]))].slice(0, 8);
  d.dates = [...new Set(t.match(/\d{1,2} [A-Z][a-z]{2} \d{4}/g) || [])].slice(0, 6);
  d.today = (t.match(new RegExp(TODAY.source, 'g')) || []).length;
  d.verbs = [...new Set((t.match(/\b(created|updated|deleted|inactivated|deactivated|activated|removed|added)\b [^\n]{0,40}/g) || []))].slice(0, 12);
  d.smells = smells(t); d.layout = await layout(dlg);
  d.shot = `shots-23dec/${slug(key)}-${i}.png`; await dlg.screenshot({ path: `${OUT}/${d.shot}` }).catch(() => page.screenshot({ path: `${OUT}/${d.shot}` }));
  const more = vis(dlg.getByText(/^Show \d+ more$/)).first(); if (await more.count()) { await more.click().catch(() => {}); await page.waitForTimeout(1200); const t2 = clean(await dlg.innerText()); d.expandedSmells = smells(t2); d.expanded = t2.slice(0, 3000); }
  d.filters = (await vis(dlg.getByRole('button')).allInnerTexts().catch(() => [])).map(clean).filter(x => x && x.length < 25).slice(0, 15);
  d.search = await vis(dlg.locator('input')).evaluateAll(e => e.map(x => x.placeholder)).catch(() => []);
  return d;
}

for (const sc of all) {
  const key = sc.url; if (prev[key] && !prev[key].error) continue;
  const res = { group: sc.group, name: sc.name, url: sc.url, controls: [], dialogs: [] };
  try {
    await page.goto(sc.url); await page.waitForTimeout(9000);
    if (/login/.test(page.url())) { console.log('SESSION EXPIRED - stopping'); break; }
    res.finalUrl = page.url(); res.title = clean(await vis(page.locator('main')).last().innerText().catch(() => '')).slice(0, 80);
    if (sc.edit) { const e = vis(page.getByRole('button', { name: 'Edit', exact: true })).first(); if (await e.count()) { await e.click(); await page.waitForTimeout(2500); } }
    const ctrls = vis(page.locator('button, a, [role=menuitem], [role=tab]').filter({ hasText: /^\s*(audit\s*history|history)\s*(\(\d+\))?\s*$/i })
      .or(page.locator('button[aria-label*="udit" i], button[title*="udit" i], button[aria-label*="istory" i], button[title*="istory" i], button:has(svg[data-testid*="History"]), button:has(svg[data-testid*="Restore"])')));
    res.actions = [...new Set(await vis(page.locator('main button')).evaluateAll(b => b.map(x => (x.innerText || x.getAttribute('aria-label') || '').trim().split('\n')[0]).filter(t => t && t.length < 40)))].slice(0, 30);
    const n = await ctrls.count(); res.controls = await ctrls.evaluateAll(b => b.map(x => (x.innerText || x.getAttribute('aria-label') || x.getAttribute('title') || x.querySelector('svg')?.getAttribute('data-testid') || '?').trim()));
    for (let i = 0; i < Math.min(n, 4); i++) {
      const before = page.url(); await vis(page.locator('button, a, [role=menuitem], [role=tab]').filter({ hasText: /^\s*(audit\s*history|history)\s*(\(\d+\))?\s*$/i })
        .or(page.locator('button[aria-label*="udit" i], button[title*="udit" i], button[aria-label*="istory" i], button[title*="istory" i], button:has(svg[data-testid*="History"]), button:has(svg[data-testid*="Restore"])'))).nth(i).click().catch(() => {});
      await page.waitForTimeout(6000);
      let dlg = vis(page.locator('[role=dialog], .MuiDrawer-paper, [role=presentation] .MuiPaper-root')).filter({ hasText: /change|history|audit/i }).last();
      if (!(await dlg.count())) dlg = vis(page.locator('main')).last();
      const d = { control: res.controls[i], ...(await readDialog(dlg, sc.name, i)) };
      if (page.url() !== before) d.navigated = page.url();
      res.dialogs.push(d);
      await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
      if (page.url() !== before) { await page.goto(sc.url); await page.waitForTimeout(7000); if (sc.edit) { const e = vis(page.getByRole('button', { name: 'Edit', exact: true })).first(); if (await e.count()) { await e.click(); await page.waitForTimeout(2000); } } }
    }
  } catch (e) { res.error = String(e.message).slice(0, 300); }
  prev[key] = res; save();
  console.log(`${sc.name.slice(0, 32).padEnd(32)} ctrls ${res.controls.length} ${res.dialogs.map(d => `[${d.count ?? '?'} ch, today ${d.today}, smells ${d.smells.length}, layout ${d.layout?.bad?.length ?? 0}]`).join(' ')} ${res.error || ''}`);
}
console.log('BLOCKED WRITES:', log.filter(x => /BLOCKED/.test(x)).length); await browser.close();
