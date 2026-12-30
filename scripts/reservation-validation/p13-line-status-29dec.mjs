// 29 Dec copy of p2-line-status.mjs: writes to 29dec/shots and scratch/res29, reads the new header.
// Usage: ID=828 MATCH="Heritage Suite" STATUS=Confirmed CONF="BCH-58213" TAG=R1-hotel-conf node ...
// Itinerary > the line's status chip > pick STATUS; fills a confirmation number if a dialog asks; records the result.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, MATCH, STATUS, CONF = '', TAG = 'lstatus' } = process.env;
const { browser, page } = await session(); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true });
const out = { ID, MATCH, STATUS, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp|apiproxy/.test(r.url()) && !/hubs|ai\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^https:\/\/[^/]+/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3500);
  const row = vis(page.locator('tr')).filter({ hasText: new RegExp(MATCH) }).first();
  await row.getByText(/^(Pending|Confirmed|On Request|Held|Ticketed|Failed)$/).first().click(); await page.waitForTimeout(1200);
  await vis(page.getByRole('menuitem', { name: STATUS, exact: true }).or(page.getByRole('option', { name: STATUS, exact: true }))).first().click(); await page.waitForTimeout(2500);
  const d = vis(page.locator('[role=dialog]')).last();
  if (await d.count()) { out.dialog = clean(await d.innerText()).slice(0, 1200); out.fields = await vis(d.locator('input, textarea')).evaluateAll(e => e.map(x => (x.placeholder || x.name || x.getAttribute('aria-label')) + '=' + x.value)); await shot(page, `../29dec/shots/p2-${TAG}-dialog`);
    if (CONF) { const f = vis(d.locator('input:not([type=checkbox]), textarea')).first(); if (await f.count()) await f.fill(CONF); }
    const ok = vis(d.getByRole('button').filter({ hasNotText: /^(Cancel|Close)$/ })).last(); out.okLabel = await ok.innerText(); if (process.env.SAVE !== '0') { await ok.click(); await page.waitForTimeout(3500); } }
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  await page.waitForTimeout(1500); out.rowAfter = clean(await vis(page.locator('tr')).filter({ hasText: new RegExp(MATCH) }).first().innerText()).replace(/\n/g, ' | ');
  out.header = clean(await vis(page.locator('main')).last().innerText()).match(/Status\s+([A-Za-z ]+?)\s+Products[\s\S]{0,120}/)?.[0];
  await shot(page, `../29dec/shots/p2-${TAG}-after`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `../29dec/shots/p2-${TAG}-error`); }
fs.writeFileSync(`scratch/res29/p2-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
