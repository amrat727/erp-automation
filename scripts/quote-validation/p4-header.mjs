// Usage: ID=229 BTN="Publish" [CONFIRM=regex|0] TAG=Q1-publish node scripts/quote-validation/p4-header.mjs
// Clicks a header button of the quote page, records any dialog, confirms it, records header/progress after.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, BTN, CONFIRM = '^(Publish|Yes|Confirm|OK|Continue|Save)', TAG = 'hdr', MENU } = process.env;
const { browser, page } = await session({ allowWrites: process.env.WRITE !== '0' }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { ID, BTN, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp|apiproxy/.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
const head = async () => clean(await vis(page.locator('main')).last().innerText()).split('Summary')[0].replace(/^[\s\S]*?(QT-\d+[\s\S]*)$/, '$1').slice(-700);
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  const main = vis(page.locator('main')).last();
  out.buttons = await vis(main.locator('button')).evaluateAll(e => e.map(b => (b.innerText.trim() || b.getAttribute('aria-label') || '') + (b.disabled ? ' [disabled]' : '')).filter(Boolean).slice(0, 25));
  await vis(main.getByRole('button', { name: new RegExp('^\\s*' + BTN) })).first().click(); await page.waitForTimeout(2500);
  if (MENU) { out.menu = await vis(page.getByRole('menuitem')).allInnerTexts(); await vis(page.getByRole('menuitem', { name: new RegExp(MENU) })).first().click(); await page.waitForTimeout(3000); }
  page.context().on('page', async p => { await p.waitForLoadState().catch(() => {}); out.newPage = p.url(); });
  const d = vis(page.locator('[role=dialog]')).last();
  if (await d.count()) { out.dialog = clean(await d.innerText()).slice(0, 4000); await shot(page, `p4-${TAG}-dialog`);
    if (CONFIRM !== '0') { const ok = vis(d.getByRole('button', { name: new RegExp(CONFIRM, 'i') })).last(); if (await ok.count()) { await ok.click(); await page.waitForTimeout(4000); } } }
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  await page.waitForTimeout(1500); out.headerAfter = await head(); await shot(page, `p4-${TAG}-after`);
  out.pages = page.context().pages().map(p => p.url());
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p4-${TAG}-error`); }
fs.writeFileSync(`scratch/qt23/p4-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
