// Usage: ID=229 MATCH="Morning Desert" ACTION="Remove line" TAG=Q1-remove node scripts/quote-validation/p2-line-action.mjs
// Opens a quote's Itinerary, finds the line whose text matches MATCH, opens its ... menu and clicks ACTION, confirms if asked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, MATCH, ACTION, TAG = 'line' } = process.env;
const { browser, page } = await session(); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { ID, MATCH, ACTION, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /apiproxy/.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\/pilot/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
  const row = vis(page.locator('tr, [role=row]')).filter({ hasText: new RegExp(MATCH) }).first();
  const b = await row.boundingBox(); await page.mouse.click(1397, b.y + b.height / 2); await page.waitForTimeout(1500);
  await vis(page.getByRole('menuitem', { name: ACTION })).first().click(); await page.waitForTimeout(2000);
  const dlg = vis(page.locator('[role=dialog]')).last();
  if (await dlg.count()) { out.dialog = clean(await dlg.innerText()).slice(0, 600); await shot(page, `p2-${TAG}-dialog`);
    const ok = vis(dlg.getByRole('button', { name: /^(Remove|Delete|Yes|Confirm|OK)/i })).last(); if (await ok.count() && process.env.CONFIRM !== '0') { await ok.click(); await page.waitForTimeout(3000); } }
  out.toast = clean(await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  await page.waitForTimeout(2000); await shot(page, `p2-${TAG}-after`);
  const t = clean(await vis(page.locator('main')).last().innerText()); out.itinerary = t.slice(t.indexOf('DATE'), t.indexOf('DATE') + 900);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p2-${TAG}-error`); }
fs.writeFileSync(`scratch/qt23/p2-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
