// Usage: ID=229 PCTS=12,20,20 [ROUND="Nearest 1"] TAG=Q1-markup [SAVE=0] node scripts/quote-validation/p3-markup.mjs
// Pricing tab > Edit Markup; types Markup % per line (in table order), reads the live Sell per line, saves.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, PCTS = '', ROUND, TAG = 'markup' } = process.env;
const { browser, page } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true });
const out = { ID, PCTS, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /apiproxy/.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\/pilot/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 400)}`); });
const rows = async () => (await vis(page.locator('main table').filter({ hasText: 'Markup %' }).locator('tbody tr')).evaluateAll(trs => trs.map(tr => [...tr.querySelectorAll('td')].map(td => { const i = td.querySelector('input'); return (i ? i.value : td.innerText).replace(/\s+/g, ' ').trim(); }))));
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('tab', { name: /^Pricing/ })).first().click(); await page.waitForTimeout(5000);
  await vis(page.getByRole('button', { name: /Edit Markup/i })).first().click(); await page.waitForTimeout(2500);
  out.before = await rows();
  if (ROUND) { await vis(page.getByText('No rounding')).first().click(); await page.waitForTimeout(800); out.roundOptions = await vis(page.getByRole('option')).allInnerTexts(); await vis(page.getByRole('option', { name: ROUND })).first().click(); await page.waitForTimeout(1000); }
  const p = PCTS.split(',').filter(x => x !== '');
  for (let i = 0; i < p.length; i++) { const inp = vis(page.locator('main table').filter({ hasText: 'Markup %' }).locator('tbody tr')).nth(i).locator('input').first(); await inp.click(); await inp.fill(p[i]); await page.keyboard.press('Tab'); await page.waitForTimeout(700); }
  out.typed = await rows(); await shot(page, `p3-${TAG}-typed`);
  out.breakupTyped = clean(await vis(page.locator('main')).last().innerText()).split('Complete breakup').pop().slice(0, 400);
  if (process.env.SAVE !== '0') { await vis(page.locator('main button')).filter({ hasText: /^\s*Save( \(\d+\))?\s*$/ }).last().click(); await page.waitForTimeout(4000); }
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  await page.reload(); await vis(page.getByRole('tab', { name: /^Pricing/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('tab', { name: /^Pricing/ })).first().click(); await page.waitForTimeout(4000);
  const t = clean(await vis(page.locator('main')).last().innerText()); out.pricingAfter = t.slice(t.lastIndexOf('Edit Markup'), t.lastIndexOf('Edit Markup') + 1300);
  await shot(page, `p3-${TAG}-after`);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3000);
  const it = clean(await vis(page.locator('main')).last().innerText()); out.itineraryTotals = it.slice(it.indexOf('Total Cost'), it.indexOf('Total Cost') + 200);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p3-${TAG}-error`); }
fs.writeFileSync(`scratch/qt23/p3-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
