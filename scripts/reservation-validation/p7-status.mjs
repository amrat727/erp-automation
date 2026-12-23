// Usage: ID=829 STATUS=Cancelled [SAVE=0] [REASON="..."] [CHARGE=amount] TAG=R2-cancel node ... - header status chip > STATUS; records the dialog and result.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, STATUS, REASON = '', TAG = 'status' } = process.env;
const { browser, page } = await session({ allowWrites: process.env.SAVE !== '0' || process.env.WRITE === '1' }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true });
const out = { ID, STATUS, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 600)}`); });
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  const chips = vis(page.getByText(/^(Pending|Confirmed|On Request|Held|Cancelled)$/)); const n = await chips.count();
  for (let i = 0; i < n; i++) { const bb = await chips.nth(i).boundingBox(); if (bb && bb.y < 170 && bb.x > 600) { await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); break; } }
  await page.waitForTimeout(1500); out.options = await vis(page.getByRole('menuitem').or(page.getByRole('option'))).allInnerTexts();
  await vis(page.getByRole('menuitem', { name: STATUS, exact: true }).or(page.getByRole('option', { name: STATUS, exact: true }))).first().click(); await page.waitForTimeout(3000);
  const d = vis(page.locator('[role=dialog]')).last();
  if (await d.count()) {
    out.dialog = clean(await d.innerText()).slice(0, 3000);
    out.fields = await vis(d.locator('input, textarea')).evaluateAll(e => e.map(x => (x.placeholder || x.name || x.getAttribute('aria-label') || x.type) + '=' + (x.type === 'checkbox' ? x.checked : x.value)));
    await shot(page, `p7-${TAG}-dialog`);
    if (REASON) { const r = vis(d.locator('textarea, input[placeholder*=eason i], input[placeholder*=ote i]')).first(); if (await r.count()) await r.fill(REASON); }
    if (process.env.SAVE !== '0') { const ok = vis(d.getByRole('button').filter({ hasNotText: /^(Cancel|Close|Back|Keep)/ })).last(); out.okLabel = await ok.innerText(); await ok.click(); await page.waitForTimeout(5000); }
  }
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  await page.waitForTimeout(1500); out.header = clean(await page.locator('body').innerText()).match(/(Pending|Confirmed|On Request|Held|Cancelled)\s*\n?\s*TOTAL[\s\S]{0,40}/)?.[0];
  await shot(page, `p7-${TAG}-after`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p7-${TAG}-error`); }
fs.writeFileSync(`scratch/res23/p7-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
