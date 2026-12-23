// Quote header status chip > pick STATUS (e.g. Accepted) like a user.
import { session, shot, toast, clean } from './lib.mjs';
import fs from 'fs';
const { ID, STATUS, TAG = `q${ID}-${STATUS}` } = process.env;
const { browser, page, api } = await session();
const vis = l => l.filter({ visible: true }); const out = {};
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  const chip = vis(page.locator('main').getByText(/^(Quoted|Re-quoted|Accepted|Booked|Declined|Lost|Cancelled|Expired)$/)).first();
  out.from = await chip.innerText(); { const all = vis(page.locator('main').getByText(/^(Quoted|Re-quoted|Accepted|Booked|Declined|Lost|Cancelled|Expired)$/)); const n = await all.count(); for (let i = 0; i < n; i++) { const bb = await all.nth(i).boundingBox(); if (bb && bb.y > 90 && bb.y < 140 && bb.x > 400) { await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); break; } } } await page.waitForTimeout(2000);
  out.options = await vis(page.getByRole('menuitem').or(page.getByRole('option'))).allInnerTexts();
  await page.screenshot({ path: `reports/Quote-Validation/shots/p5-${TAG}-menu.png` });
  const n0 = api.length;
  await vis(page.getByRole('menuitem').or(page.getByRole('option'))).filter({ hasText: new RegExp(`^${STATUS}`) }).first().click(); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]').filter({ visible: true });
  if (await d.count()) { out.dialog = clean(await d.last().innerText()).slice(0, 800); const ok = d.last().getByRole('button').filter({ hasNotText: /^(Cancel|Close)$/ }).last(); out.confirm = await ok.innerText(); await ok.click(); await page.waitForTimeout(5000); }
  await page.waitForTimeout(4000); out.toast = await toast(page);
  out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 300)}`);
  out.buttons = (await vis(page.getByRole('button')).allInnerTexts()).filter(s => /Convert|Publish|Edit|Document/.test(s));
  await shot(page, `p5-${TAG}-after`, false);
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, `p5-${TAG}-error`); }
fs.writeFileSync(`scratch/qt23/p5-${TAG}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 3000)); await browser.close();
