// Usage: ID=229 V=V1 TAG=Q1-bb1 node scripts/quote-validation/p3-bring-back.mjs  - Versions tab > Bring Back on version V, confirm, read itinerary.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, V, TAG = 'bb' } = process.env;
const { browser, page } = await session(); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { ID, V, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /\/quotes\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 200)}`); });
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('tab', { name: /^Versions/ })).first().click(); await page.waitForTimeout(3500);
  const bbs = vis(page.getByRole('button', { name: /Bring Back/ })); const nV = await bbs.count(); out.versionCount = nV; await bbs.nth(nV - +V.replace('V', '')).click(); await page.waitForTimeout(2000);
  const d = vis(page.locator('[role=dialog]')).last(); if (await d.count()) { out.dialog = clean(await d.innerText()).slice(0, 600); await shot(page, `p3-${TAG}-dialog`); await vis(d.getByRole('button', { name: /Bring|Restore|Yes|Confirm/i })).last().click(); await page.waitForTimeout(4000); }
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  const tv = clean(await vis(page.locator('main')).last().innerText()); out.versions = tv.slice(tv.lastIndexOf('Save Version'), tv.lastIndexOf('Save Version') + 600);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3500);
  const t = clean(await vis(page.locator('main')).last().innerText()); out.itinerary = t.slice(t.indexOf('DATE'), t.indexOf('DATE') + 1400); await shot(page, `p3-${TAG}-after`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p3-${TAG}-error`); }
fs.writeFileSync(`scratch/qt23/p3-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
