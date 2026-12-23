// Usage: ID=229 ADULTS=2 AGES=5,11 REF="AGH-SHARMA-APR27" REMARKS="..." TAG=Q1-convert node scripts/quote-validation/p4-convert.mjs
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, ADULTS, AGES = '', REF = '', REMARKS = '', TAG = 'convert' } = process.env;
const { browser, page } = await session(); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { ID, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 400)}`); });
const ages = AGES.split(',').filter(Boolean);
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  await vis(page.locator('main').last().getByRole('button', { name: /^\s*Convert to Reservation/ })).first().click(); await page.waitForTimeout(6000);
  const cfg = vis(page.locator('main')).last();
  const inputs = vis(cfg.locator('input')).filter({ has: page.locator('xpath=self::*[not(@type) or @type="text" or @type="number"]') });
  const row = vis(page.getByText('Config', { exact: true })).first().locator('xpath=ancestor::*[.//button][1]/following-sibling::*[1]');
  // set adult / child by typing into the counters of config row 1
  const counters = vis(page.locator('input')).filter({ hasNot: page.locator('[placeholder]') });
  const cvals = await vis(page.locator('input:not([placeholder]):not([aria-hidden=true])')).evaluateAll(e => e.map(x => x.value));
  out.countersBefore = cvals;
  const setNth = async (n, v) => { const i = vis(page.locator('input:not([placeholder]):not([aria-hidden=true])')).nth(n); await i.click({ clickCount: 3 }); await i.fill(String(v)); await page.keyboard.press('Tab'); await page.waitForTimeout(800); };
  if (ADULTS) await setNth(0, ADULTS); if (ages.length) await setNth(1, ages.length); await page.waitForTimeout(1200);
  out.afterChild = clean(await cfg.innerText()).split('Configuration')[1]?.split('Itinerary')[0];
  out.countersAfter = await vis(page.locator('input:not([placeholder]):not([aria-hidden=true])')).evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || '') + '=' + x.value));
  await shot(page, `p4-${TAG}-pax`);
  if (REMARKS) await vis(page.getByPlaceholder('Remarks')).first().fill(REMARKS);
  if (REF) await vis(page.getByPlaceholder('Client Reference')).first().fill(REF);
  if (process.env.SAVE !== '0') { await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(8000); }
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  out.url = page.url(); await shot(page, `p4-${TAG}-after`);
  out.page = clean(await vis(page.locator('main')).last().innerText()).slice(0, 1500);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p4-${TAG}-error`); }
fs.writeFileSync(`scratch/qt23/p4-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
