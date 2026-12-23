// On a quote page: click a header action (Publish / Convert to Reservation / status) like a user, confirm its dialog, read result.
//   ID=227 ACTION="Publish" TAG=E1-publish node scripts/enquiry-validation/p5-quote-action.mjs
import { session, shot, toast, clean, typeDate } from './lib.mjs';
import fs from 'fs';
const { ID, ACTION, TAG = `q${ID}-${ACTION}` } = process.env;
const { browser, page, log, api } = await session();
const vis = l => l.filter({ visible: true }); const out = { ID, ACTION };
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  out.before = clean(await vis(page.locator('main')).last().innerText()).slice(0, 400);
  const n0 = api.length;
  await vis(page.getByRole('button').filter({ hasText: new RegExp(`^${ACTION}$`) })).first().click(); await page.waitForTimeout(4000);
  const d = page.locator('[role=dialog]').filter({ visible: true });
  if (await d.count()) { out.dialog = clean(await d.last().innerText()).slice(0, 2000); await page.screenshot({ path: `reports/Enquiry-Validation/shots/p5-${TAG}-dialog.png` });
    out.dialogInputs = await d.last().locator('input,textarea').evaluateAll(e => e.map(x => `${x.placeholder || x.getAttribute('aria-label') || x.type}=${x.type === 'checkbox' ? x.checked : x.value}`));
    if (process.env.ARR) { const dts = d.last().getByPlaceholder('DD MMM YYYY'); if ((await dts.count()) && !(await dts.nth(0).inputValue())) await typeDate(page, dts.nth(0), process.env.ARR); if ((await dts.count()) > 1 && !(await dts.nth(1).inputValue()) && process.env.DEP) await typeDate(page, dts.nth(1), process.env.DEP); }
    if (!process.env.NO_CONFIRM) { const ok = d.last().getByRole('button').filter({ hasNotText: /^(Cancel|Close|Back)$/ }).last(); out.confirm = (await ok.innerText()).trim(); await ok.click(); await page.waitForTimeout(10000); } }
  else await page.waitForTimeout(8000);
  out.toast = await toast(page); out.url = page.url();
  out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 400)}`);
  await shot(page, `p5-${TAG}-after`); out.after = clean(await vis(page.locator('main')).last().innerText()).slice(0, 1200);
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, `p5-${TAG}-error`); }
fs.writeFileSync(`scratch/enq23/p5-${TAG}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 5000)); await browser.close();
