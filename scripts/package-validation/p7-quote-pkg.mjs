// Usage: ID=233 PKG="Old Dubai Heritage Escape" START="10 Apr 2027" node ... - Quote > Itinerary > Add Package, add it, read the priced lines.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, PKG, START } = process.env;
const { browser, page } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = { ID, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 3000)}`); });
try {
  await page.goto('/quotes/' + ID); await page.waitForTimeout(9000);
  const it = vis(page.getByRole('tab', { name: /^Itinerary/ })); if (await it.count()) { await it.first().click(); await page.waitForTimeout(3000); }
  await vis(page.getByText('Add Package', { exact: true })).first().click(); await page.waitForTimeout(4000);
  const d = vis(page.locator('[role=dialog]')).last(); out.dialog = clean(await d.innerText()).slice(0, 1500);
  out.dialogInputs = await vis(d.locator('input')).evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || x.type) + '=' + x.value));
  await d.getByText(new RegExp('^' + PKG)).first().click(); await page.waitForTimeout(1500);
  out.afterPick = clean(await d.innerText()).slice(0, 1500); await shot(page, `p7-q${ID}-add-package`);
  await d.getByRole('button', { name: 'Add Package' }).click(); await page.waitForTimeout(7000);
  out.toast = (await vis(page.locator('[role=alert]')).allInnerTexts()).map(clean).join(' | ');
  const t = clean(await vis(page.locator('main')).last().innerText()); out.quoteAfter = t.slice(t.lastIndexOf('DATE') >= 0 ? t.lastIndexOf('DATE') : 0).slice(0, 2500);
  await shot(page, `p7-q${ID}-after`);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, `p7-q${ID}-error`); }
fs.writeFileSync(`scratch/pkg23/p7-q${ID}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify({ ...out, saves: out.saves.map(s => s.slice(0, 2500)) }, null, 1).slice(0, 9000));
await browser.close();
