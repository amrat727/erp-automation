// Usage: ID=229 STEP=version REMARKS="..." TAG=Q1-v1 node ...   |  ID=229 STEP=follow OUTCOME="regex" BY="Amrat" NEXT="28 Dec 2026" REMARKS="..." TAG=Q1-f1 node ...
import { session, shot, typeDate, clean } from './lib.mjs';
import fs from 'fs';
const { ID, STEP, REMARKS = '', OUTCOME, BY, NEXT, TAG = STEP } = process.env;
const { browser, page } = await session(); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { ID, STEP, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /\/quotes\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\/pilot/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  const tab = STEP === 'version' ? 'Versions' : 'Follow-ups';
  await vis(page.getByRole('tab', { name: new RegExp('^' + tab) })).first().click(); await page.waitForTimeout(3500);
  await vis(page.getByRole('button', { name: STEP === 'version' ? /Save Version/ : /Add Follow-up/ })).first().click(); await page.waitForTimeout(2000);
  const d = vis(page.locator('[role=dialog]')).last();
  if (STEP === 'follow') {
    if (OUTCOME) { await d.getByRole('combobox').first().click(); await page.waitForTimeout(1000); out.outcomeOptions = await vis(page.getByRole('option')).allInnerTexts(); await vis(page.getByRole('option', { name: new RegExp(OUTCOME, 'i') })).first().click(); await page.waitForTimeout(600); }
    if (NEXT) { await typeDate(page, vis(d.getByPlaceholder('DD MMM YYYY')).nth(1), NEXT); }
    if (BY) { const c = vis(d.getByRole('combobox')).last(); await c.click(); await page.keyboard.type(BY, { delay: 60 }); await page.waitForTimeout(1500); out.byOptions = await vis(page.getByRole('option')).allInnerTexts(); await vis(page.getByRole('option')).first().click(); await page.waitForTimeout(600); }
  }
  await vis(d.locator('input, textarea')).last().fill(REMARKS);
  out.dialog = clean(await d.innerText()).slice(0, 500); await shot(page, `p3-${TAG}-filled`);
  await vis(d.getByRole('button', { name: STEP === 'version' ? 'Save Version' : 'Save', exact: true })).last().click(); await page.waitForTimeout(3500);
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  const t = clean(await vis(page.locator('main')).last().innerText()); out.after = t.slice(t.lastIndexOf('History') + 7, t.lastIndexOf('History') + 900);
  await shot(page, `p3-${TAG}-after`);
  out.header = clean(await vis(page.locator('main')).last().innerText()).slice(0, 400);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p3-${TAG}-error`); }
fs.writeFileSync(`scratch/qt23/p3-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
