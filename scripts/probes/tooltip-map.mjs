// 13 Dec 2026 READ-ONLY: read every (i) tooltip in the ERP, screen by screen, to map what each field is for.
// For each screen from the side menu: the list page, each tab, the Add/New form and the first record (opened, never saved).
// Writes are BLOCKED (probe-lib). Output: JSON with, per view, the tooltips (section, field, text) and the field labels that have no (i).
// Run: node scripts/probes/tooltip-map.mjs <menu.json> <out.json> [urlFilter]
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';
const [MENU, OUT, ONLY] = process.argv.slice(2);
const menu = JSON.parse(fs.readFileSync(MENU, 'utf-8')).filter(m => !ONLY || m.url.includes(ONLY));
const res = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf-8')) : {};
const log = []; const { browser, page } = await open({ log });
page.on('dialog', d => d.dismiss().catch(() => {}));

async function grab() {
  await page.waitForTimeout(1500);
  return page.evaluate(() => {
    const vis = e => !!(e.offsetParent || e.getClientRects().length);
    const isInfo = e => e.matches('span[aria-label]') && e.querySelector('svg path[d^="M11 7h2v2h-2z"]');
    // an OPEN dialog if there is one (hidden ones stay in the page), else the main page
    const dlg = [...document.querySelectorAll('[role=dialog], [role=presentation] .MuiDrawer-paper')].filter(d => vis(d) && d.getBoundingClientRect().width > 200 && d.querySelector('label, input, h1, h2, h3, h4, h5, h6, table')).pop();
    const scope = dlg || document.querySelector('main') || document.body;
    const section = e => {
      let n = e; for (let k = 0; k < 12 && n; k++) { n = n.parentElement; const h = n?.querySelector(':scope > * h1, :scope > * h2, :scope > * h3, :scope > * h4, :scope > * h5, :scope > * h6, :scope > h6, :scope > h5'); if (h && h.innerText.trim()) return h.innerText.trim().split('\n')[0].slice(0, 50); }
      return '';
    };
    const labelOf = e => { let p = e.parentElement; for (let k = 0; k < 3 && p; k++) { const t = [...p.childNodes].filter(n => n !== e && !(n.nodeType === 1 && isInfo(n))).map(n => n.textContent.trim()).join(' ').replace(/\*/g, '').replace(/\s+/g, ' ').trim(); if (t) return t.slice(0, 70); p = p.parentElement; } return ''; };
    const tips = [...scope.querySelectorAll('span[aria-label]')].filter(e => vis(e) && isInfo(e)).map(e => ({ section: section(e), field: labelOf(e), tip: e.getAttribute('aria-label') }));
    const labels = [...scope.querySelectorAll('label, th, [role=columnheader]')].filter(vis).map(l => ({ text: l.innerText.replace(/\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 60), hasTip: !!l.querySelector('span[aria-label] svg path[d^="M11 7h2v2h-2z"]'), kind: l.tagName === 'LABEL' ? 'field' : 'column' })).filter(l => l.text);
    const title = (scope.querySelector('h1,h2,h3,h4,h5,h6')?.innerText || document.title).trim().split('\n')[0].slice(0, 60);
    return { title, tips, labels };
  });
}
const save = () => fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
const tabsIn = async () => page.locator('main [role=tab]').evaluateAll(t => t.filter(e => e.offsetParent).map(e => e.innerText.trim()).filter(Boolean));
async function closeOverlay() { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(600); const c = page.locator('[role=dialog]').getByRole('button', { name: /^(Cancel|Close|Discard|Leave|No)$/ }).first(); if (await c.count()) await c.click().catch(() => {}); await page.waitForTimeout(600); }

for (const m of menu) {
  const key = m.url; if (res[key]?.done) continue;
  const views = {};
  try {
    await page.goto(m.url); await page.waitForTimeout(9000);
    views['list'] = await grab();
    for (const t of (await tabsIn()).slice(0, 12)) { await page.locator('main [role=tab]', { hasText: t }).first().click().catch(() => {}); await page.waitForTimeout(3500); views['tab: ' + t] = await grab(); }
    await page.goto(m.url); await page.waitForTimeout(8000);
    const add = page.locator('main').getByRole('button', { name: /^(\+\s*)?(Add|New|Create)\b/i }).first();
    if (await add.count() && await add.isVisible()) {
      await add.click().catch(() => {}); await page.waitForTimeout(4000); views['add form'] = await grab();
      for (const t of (await tabsIn()).slice(0, 8)) { await page.locator('main [role=tab]', { hasText: t }).first().click().catch(() => {}); await page.waitForTimeout(2500); views['add form tab: ' + t] = await grab(); }
      await closeOverlay();
    }
    await page.goto(m.url); await page.waitForTimeout(8000);
    const row = page.locator('main tbody tr').first();
    if (await row.count() && !/no records|no data/i.test(await row.innerText().catch(() => ''))) {
      const u0 = page.url(); await row.click().catch(() => {}); await page.waitForTimeout(5000);
      if (page.url() !== u0 || await page.locator('[role=dialog]').count()) {
        views['open record'] = await grab();
        for (const t of (await tabsIn()).slice(0, 10)) { await page.locator('main [role=tab]', { hasText: t }).first().click().catch(() => {}); await page.waitForTimeout(3500); views['record tab: ' + t] = await grab(); }
        const edit = page.getByRole('button', { name: 'Edit', exact: true }).first();
        if (await edit.count() && await edit.isVisible()) { await edit.click().catch(() => {}); await page.waitForTimeout(3500); views['record edit'] = await grab(); }
      }
    }
  } catch (e) { views.error = String(e).slice(0, 200); }
  res[key] = { group: m.group, name: m.name, views, done: true }; save();
  const nt = Object.values(views).reduce((a, v) => a + (v.tips?.length || 0), 0);
  console.log(`${m.url} | ${m.group} > ${m.name} | views ${Object.keys(views).length} | tips ${nt}`);
}
console.log('WRITES (must be none sent):', JSON.stringify(log.filter(x => x.startsWith('SENT'))));
await browser.close();
