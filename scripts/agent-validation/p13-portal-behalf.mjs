// B2B portal as Sahil > Account menu > Work as Another Agent > TARGET; read header, credit, bookings, products, menus; then stop working as. No bookings.
import { b2b } from '../lib/b2b-lib.mjs';
import fs from 'fs';
const TARGET = process.env.TARGET || 'Blue Lagoon';
const { browser, page } = await b2b({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1200 });
const clean = s => s.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
const vis = l => l.filter({ visible: true }); const out = { calls: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && !/hubs|analytics|log/.test(r.url())) out.calls.push(`${m} ${r.url().replace(/^https:\/\/[^/]+/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
const shot = n => page.screenshot({ path: `reports/Agent-Validation/shots/${n}.png`, fullPage: true });
const header = async () => [...new Set(await page.locator('header button, header a').evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.innerText || '').trim())))].filter(Boolean).slice(0, 14);
try {
  await page.goto('/'); await page.waitForTimeout(9000); if (/login/.test(page.url())) throw Error('portal session expired');
  await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500);
  await vis(page.getByText(/^Work as Another Agent/)).first().click(); await page.waitForTimeout(3000);
  const dlg = vis(page.locator('[role=dialog]')).last(); out.dialog = clean(await dlg.innerText()).slice(0, 1500); await shot('p13-work-as-dialog');
  const opt = vis(dlg.getByText(new RegExp(TARGET))).first(); if (!(await opt.count())) throw Error('target not offered');
  await opt.click(); await page.waitForTimeout(2000);
  const go = vis(dlg.getByRole('button', { name: /^(Continue|Start|Work as|Switch|Sign in)/ })).last(); if (await go.count()) { out.goLabel = await go.innerText(); await go.click(); }
  await page.waitForTimeout(9000);
  out.banner = (await vis(page.getByText(/working as|on behalf|acting as/i)).allInnerTexts()).map(clean).slice(0, 4);
  out.header = await header(); await shot('p13-behalf-home');
  out.homeText = clean(await page.locator('body').innerText()).slice(0, 1500);
  await page.goto('/bookings'); await page.waitForTimeout(8000); out.bookings = clean(await page.locator('body').innerText()).slice(0, 1500); await shot('p13-behalf-bookings');
  for (const p of ['/accounts', '/finance', '/wallet']) { await page.goto(p); await page.waitForTimeout(6000); if (!/404|not found/i.test(await page.locator('body').innerText())) { out['page ' + p] = clean(await page.locator('body').innerText()).slice(0, 1500); await shot('p13-behalf' + p.replace('/', '-')); break; } }
  await page.goto('/'); await page.waitForTimeout(6000);
  out.nav = [...new Set(await page.locator('nav a, nav button, aside a').evaluateAll(e => e.map(x => (x.innerText || x.getAttribute('aria-label') || '').trim())))].filter(Boolean).slice(0, 30);
  out.searchTabs = [...new Set(await vis(page.locator('[role=tab]')).allInnerTexts())].map(clean).slice(0, 20);
} catch (e) { out.error = String(e).slice(0, 300); await shot('p13-error'); }
try { // stop working as
  const stop = vis(page.getByRole('button', { name: /stop|exit|return|back to/i })).first();
  if (await stop.count()) { out.stopLabel = await stop.innerText(); await stop.click(); await page.waitForTimeout(5000); }
  else { await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500); out.menuWhileActing = clean(await vis(page.locator('[role=menu], [role=dialog], .MuiPopover-paper')).last().innerText().catch(() => '')).slice(0, 600); const s2 = vis(page.getByText(/^(Stop|Exit|Return|Back to)/i)).first(); if (await s2.count()) { out.stopLabel = await s2.innerText(); await s2.click(); await page.waitForTimeout(5000); } }
  out.headerAfterStop = await header();
} catch (e) { out.stopError = String(e).slice(0, 200); }
fs.writeFileSync('scratch/agt23/p13.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 9000));
await browser.close();
