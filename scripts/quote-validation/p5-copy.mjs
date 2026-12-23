// Usage: ID=229 NAME="..." CONTACT="..." TAG=Q4-copy node scripts/quote-validation/p5-copy.mjs  - header Copy quote > edit name > Save Quote
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, NAME, CONTACT, TAG = 'copy' } = process.env;
const { browser, page } = await session(); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { ID, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  await vis(page.locator('main').last().getByRole('button', { name: /^\s*Copy quote/ })).first().click(); await page.waitForTimeout(5000);
  out.prefill = await vis(page.locator('main input:not([aria-hidden=true])')).evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || '') + '=' + x.value));
  await shot(page, `p5-${TAG}-form`);
  if (NAME) await vis(page.getByPlaceholder('Quote Name')).first().fill(NAME);
  if (CONTACT) await vis(page.getByPlaceholder(/Contact/)).first().fill(CONTACT);
  await vis(page.getByRole('button', { name: /Save Quote/ })).last().click(); await page.waitForTimeout(7000);
  out.url = page.url(); out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  await shot(page, `p5-${TAG}-after`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p5-${TAG}-error`); }
fs.writeFileSync(`scratch/qt23/p5-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
