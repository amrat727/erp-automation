// Usage: ID=828 BTN="Record Receipt" KIND="Agent receipt" AMOUNT=4000 ACCOUNT="regex" REF="..." NOTES="..." [SUPPLIER=regex] [LINE=regex] TAG=R1-rcpt node ...
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, BTN = 'Record Receipt', KIND, AMOUNT, ACCOUNT, REF = '', NOTES = '', SUPPLIER, LINE, TAG = 'money' } = process.env;
const { browser, page } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true });
const out = { ID, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 500)}`); });
const pick = async (ph, re, key) => { const c = vis(page.locator('[role=dialog], .MuiDrawer-paper').last().getByPlaceholder(ph)).first(); await c.click(); await page.waitForTimeout(1200); out[key] = await vis(page.getByRole('option')).allInnerTexts(); if (re) { await vis(page.getByRole('option')).filter({ hasText: new RegExp(re, 'i') }).first().click(); await page.waitForTimeout(800); } else await page.keyboard.press('Escape'); };
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: /^Accounting/ })).first().click(); await page.waitForTimeout(3000);
  await vis(page.getByRole('button', { name: BTN, exact: true })).first().click(); await page.waitForTimeout(3500);
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
  if (KIND) { await vis(d.getByText(KIND, { exact: true })).first().click(); await page.waitForTimeout(1500); }
  if (LINE) await pick('Select itinerary line', LINE, 'lineOptions');
  if (AMOUNT) { const a = vis(d.locator('input[placeholder="0"]')).first(); out.amountDefault = await a.inputValue(); await a.click({ clickCount: 3 }); await a.fill(AMOUNT); }
  await pick('Pick a mode', process.env.REAL || null, 'realizationOptions');
  await pick('Bank or cash account', ACCOUNT || '.', 'accountOptions');
  if (SUPPLIER) await pick('Supplier', SUPPLIER, 'supplierOptions');
  if (REF) await vis(d.getByPlaceholder(/UTR/)).first().fill(REF);
  if (NOTES) await vis(d.getByPlaceholder('Enter notes')).first().fill(NOTES);
  out.form = await vis(d.locator('input, textarea')).evaluateAll(e => e.map(x => (x.placeholder || x.name) + '=' + x.value));
  await shot(page, `p4-${TAG}-filled`);
  if (process.env.SAVE !== '0') { await vis(d.getByRole('button', { name: 'Record', exact: true })).last().click(); await page.waitForTimeout(5000); }
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  out.errors = (await vis(page.locator('.Mui-error')).allInnerTexts().catch(() => [])).filter(Boolean);
  await page.waitForTimeout(1500); const t = clean(await vis(page.locator('main')).last().innerText()); out.after = t.slice(t.indexOf('Accounting'), t.indexOf('Accounting') + 900);
  await shot(page, `p4-${TAG}-after`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p4-${TAG}-error`); }
fs.writeFileSync(`scratch/res23/p4-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
