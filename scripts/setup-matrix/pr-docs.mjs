// Usage: ID=828 [DOCS="Voucher|Itinerary"] TAG=R1 node ... - Documents dialog: list options, View each document, capture its text.
import { session, clean } from '../reservation-validation/lib.mjs';
import fs from 'fs';
const { ID, TAG = 'docs' } = process.env;
const { browser, page } = await session(); // render is a POST; it only builds the document await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true });
const out = { ID, docs: {} };
const ctx = page.context(); out.net = []; page.on('requestfailed', r => out.net.push('FAILED ' + r.method() + ' ' + r.url().replace(/^.*\.net/, '') + ' ' + r.failure()?.errorText)); page.on('response', r => { if (/runasp/.test(r.url()) && r.status() >= 400) out.net.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(/^.*\.net/, '')); if (/runasp/.test(r.url()) && /document|voucher|pdf|render/i.test(r.url())) out.net.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(/^.*\.net/, '')); });
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  const open = async () => { await vis(page.getByRole('button', { name: /^Documents/ })).last().click(); await page.waitForTimeout(2500); return vis(page.locator('[role=dialog]')).last(); };
  let d = await open();
  out.dialog = clean(await d.innerText()).slice(0, 600);
  const combos = vis(d.getByRole('combobox')); out.comboCount = await combos.count();
  await combos.first().click(); await page.waitForTimeout(1200); out.docOptions = await vis(page.getByRole('option')).allInnerTexts(); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  for (let i = 1; i < out.comboCount; i++) { await combos.nth(i).click(); await page.waitForTimeout(1000); out['options' + i] = await vis(page.getByRole('option')).allInnerTexts(); await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
  const want = (process.env.DOCS ? out.docOptions.filter(o => new RegExp(process.env.DOCS, 'i').test(o) && !/ — /.test(o)) : out.docOptions).slice(0, 6);
  for (const doc of want) {
    d = vis(page.locator('[role=dialog]')).last(); if (!(await d.count())) d = await open();
    // clear multi-select chips then choose this doc
    await vis(d.getByRole('combobox')).first().click(); await page.waitForTimeout(800);
    const sel = await vis(page.getByRole('option', { selected: true })).allInnerTexts(); for (const s of sel) { await vis(page.getByRole('option', { name: s, exact: true })).first().click(); await page.waitForTimeout(300); }
    await vis(page.getByRole('option', { name: doc, exact: true })).first().click(); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    const pagePromise = ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null);
    await vis(d.getByRole('button', { name: 'View', exact: true })).last().click();
    const np = await pagePromise; let text = '';
    if (np) { await np.waitForLoadState().catch(() => {}); await np.waitForTimeout(4000); text = clean(await np.locator('body').innerText().catch(() => '')); out.docs[doc + ' url'] = np.url(); await np.screenshot({ path: `reports/Setup-Matrix-Validation/shots/${TAG}-${doc.replace(/\W+/g, '_')}.png`, fullPage: true }).catch(() => {}); await np.close(); }
    else { await page.waitForTimeout(4000); for (const f of page.frames()) { const t = await f.locator('body').innerText().catch(() => ''); if (t.length > text.length && f !== page.mainFrame()) text = t; } if (!text) text = clean(await vis(page.locator('[role=dialog]')).last().innerText().catch(() => '')); await page.screenshot({ path: `reports/Setup-Matrix-Validation/shots/${TAG}-${doc.replace(/\W+/g, '_')}.png`, fullPage: true }); await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
    out.docs[doc] = clean(text).slice(0, 3500);
  }
} catch (e) { out.error = String(e).slice(0, 300); await page.screenshot({ path: `reports/Setup-Matrix-Validation/shots/${TAG}-error.png` }); }
fs.writeFileSync(`scratch/mx27/pr/docs-${TAG}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, docs: Object.fromEntries(Object.entries(out.docs).map(([k, v]) => [k, v.slice(0, 200)])) }, null, 1));
await browser.close();
