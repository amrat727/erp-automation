// READ-ONLY screen checks: tab counts, filters, search, Audit History, dashboard enquiry widget, company time zone, widths.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page, log } = await session({ allowWrites: false });
const vis = l => l.filter({ visible: true }); const out = {};
const rows = async () => (await vis(page.locator('main tbody tr')).allInnerTexts()).map(r => (r.match(/ENQ-\d{6}/) || ['?'])[0]);
const step = async (name, fn) => { try { out[name] = await fn(); } catch (e) { out[name] = 'ERR ' + e.message.slice(0, 200); } console.log(name, '=>', JSON.stringify(out[name]).slice(0, 400)); };
await page.goto('/enquiries'); await page.waitForTimeout(10000);
await step('tabs', async () => (await vis(page.getByRole('tab')).allInnerTexts()).map(s => s.replace(/\s+/g, ' ')));
for (const t of ['Open', 'New', 'In progress', 'Won', 'Lost', 'Closed', 'All'])
  await step('tab ' + t, async () => { await vis(page.getByRole('tab', { name: new RegExp('^' + t) })).first().click(); await page.waitForTimeout(3500); return await rows(); });
await shot(page, 'p6-list-all');
// filters on the list today: only an Agent dropdown (no search box)
await step('list inputs', async () => vis(page.locator('main input')).evaluateAll(e => e.map(x => x.placeholder || x.getAttribute('aria-label') || x.type)));
await step('filter Agent=Blue Lagoon', async () => { const a = vis(page.locator('main input[placeholder="Agent"], main [aria-label="Agent"]')).first(); await a.click(); await page.waitForTimeout(1500);
  const opts = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 20); await page.keyboard.type('Blue', { delay: 60 }); await page.waitForTimeout(1500);
  await vis(page.getByRole('option')).filter({ hasText: /Blue Lagoon/ }).first().click(); await page.waitForTimeout(4000); const r = await rows(); await shot(page, 'p6-filter-agent'); return { opts, rows: r, tabs: (await vis(page.getByRole('tab')).allInnerTexts()).map(s => s.replace(/\s+/g, ' ')) }; });
// Audit History
await page.goto('/enquiries'); await page.waitForTimeout(9000);
await step('audit history', async () => { await vis(page.getByRole('button', { name: /Audit History/ })).first().click(); await page.waitForTimeout(6000);
  const t = clean(await vis(page.locator('[role=dialog], .MuiDrawer-paper')).last().innerText()); await shot(page, 'p6-audit-history', false); return t.slice(0, 2500); });
// dashboard
await step('dashboard', async () => { await page.goto('/dashboard'); await page.waitForTimeout(12000);
  const t = clean(await page.locator('body').innerText()); const i = t.search(/enquir/i); await shot(page, 'p6-dashboard'); return i < 0 ? 'no enquiry block on /dashboard: ' + t.slice(0, 300) : t.slice(Math.max(0, i - 200), i + 1200); });
// company time zone
await step('company tz', async () => { await page.goto('/company'); await page.waitForTimeout(10000); const t = clean(await page.locator('body').innerText()); const m = t.match(/.{0,80}(time ?zone|GMT|UTC).{0,120}/gi); await shot(page, 'p6-company'); return m ? m.slice(0, 6) : 'no time zone text: ' + t.slice(0, 200); });
// widths
for (const w of [1366, 1920]) { await page.setViewportSize({ width: w, height: 900 }); await page.goto('/enquiries'); await page.waitForTimeout(9000);
  await vis(page.getByRole('tab', { name: /^All/ })).first().click(); await page.waitForTimeout(3000); await shot(page, `p6-list-${w}`, false);
  await step('truncated cells ' + w, async () => page.locator('main td, main th').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 2 && e.offsetParent).map(e => e.innerText.trim().slice(0, 40)).slice(0, 20)));
  await vis(page.locator('tbody tr')).filter({ hasText: 'ENQ-000030' }).first().click(); await page.waitForTimeout(7000); await shot(page, `p6-detail-${w}`, false); }
out.blocked = log.filter(l => !/ai\/history/.test(l));
fs.writeFileSync('scratch/enq23/p6-ui.json', JSON.stringify(out, null, 1)); await browser.close();
