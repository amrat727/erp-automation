// Usage: ID=828 NET1=6350.40 TAX1="VAT" DUE="22 Jan 2027" NOTES="..." TAG=R1-inv node ...  - Accounting > Invoice > adjust line 1 > Post Invoice
import { session, shot, typeDate, clean } from './lib.mjs';
import fs from 'fs';
const { ID, NET1, TAX1, DUE, NOTES = '', TAG = 'inv' } = process.env;
const { browser, page } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true });
const out = { ID, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 500)}`); });
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: /^Accounting/ })).first().click(); await page.waitForTimeout(3000);
  await vis(page.getByRole('button', { name: 'Invoice', exact: true })).first().click(); await page.waitForTimeout(3500);
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
  const row1 = vis(d.locator('tbody tr')).first();
  if (NET1) { const n = row1.locator('input').nth(1); await n.click({ clickCount: 3 }); await n.fill(NET1); await page.keyboard.press('Tab'); await page.waitForTimeout(600); }
  if (TAX1) { await row1.getByPlaceholder('None').click(); await page.waitForTimeout(1200); out.taxOptions = await vis(page.getByRole('option')).allInnerTexts(); await vis(page.getByRole('option')).filter({ hasText: new RegExp(TAX1, 'i') }).first().click(); await page.waitForTimeout(1200); }
  if (DUE) await typeDate(page, vis(d.getByPlaceholder('DD MMM YYYY')).nth(1), DUE);
  if (NOTES) await vis(d.getByPlaceholder('Enter notes')).first().fill(NOTES);
  out.rows = await vis(d.locator('tbody tr')).evaluateAll(trs => trs.map(tr => [...tr.querySelectorAll('input')].map(i => i.value).join(' | ')));
  out.totals = clean(await d.innerText()).match(/Tax AED[^\n]*/)?.[0];
  await shot(page, `p4-${TAG}-filled`);
  if (process.env.SAVE !== '0') { await vis(d.getByRole('button', { name: 'Post Invoice' })).last().click(); await page.waitForTimeout(5000); }
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  out.errors = (await vis(page.locator('.Mui-error')).allInnerTexts().catch(() => [])).filter(Boolean);
  await page.waitForTimeout(1500); const t = clean(await vis(page.locator('main')).last().innerText()); out.after = t.slice(t.indexOf('DUE FROM AGENT'), t.indexOf('DUE FROM AGENT') + 600);
  await shot(page, `p4-${TAG}-after`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p4-${TAG}-error`); }
fs.writeFileSync(`scratch/res23/p4-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
