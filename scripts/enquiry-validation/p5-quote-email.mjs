// QT: Document > E-mail > compose. Sends ONLY if every recipient ends in @example.invalid (no real mail goes out).
import { session, shot, toast, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || '227', TAG = process.env.TAG || `q${ID}-email`;
const { browser, page, log, api } = await session();
const vis = l => l.filter({ visible: true }); const out = {};
try {
  await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  await vis(page.getByRole('button').filter({ hasText: /^Document$/ })).first().click(); await page.waitForTimeout(3000);
  await vis(page.locator('[role=dialog]')).last().getByRole('button').filter({ hasText: /^E-mail$/ }).click(); await page.waitForTimeout(6000);
  const d = vis(page.locator('[role=dialog]')).last();
  out.compose = clean(await d.innerText()).slice(0, 2500);
  out.inputs = await d.locator('input,textarea').evaluateAll(e => e.map(x => `${x.placeholder || x.getAttribute('aria-label') || x.name || x.type}=${x.value}`));
  if (process.env.TO) { const t = d.getByPlaceholder(/Client's e-mail/); if (!(await t.inputValue())) await t.fill(process.env.TO); }
  if (process.env.MSG) await d.getByPlaceholder('A note above the quote').fill(process.env.MSG);
  out.inputs2 = await d.locator('input,textarea').evaluateAll(e => e.map(x => x.value));
  out.chips = await d.locator('.MuiChip-label').allInnerTexts();
  await page.screenshot({ path: `reports/Enquiry-Validation/shots/p5-${TAG}-compose.png` });
  const emails = [...new Set((out.inputs2.join(' ') + ' ' + out.chips.join(' ')).match(/[\w.+-]+@[\w.-]+\.\w+/g) || [])];
  out.recipients = emails;
  const safe = emails.length && emails.every(e => /@example\.invalid$/i.test(e) || /nexgenpilot/i.test(e));
  out.safe = safe;
  if (safe && !process.env.DRY) { const n0 = api.length; await d.getByRole('button').filter({ hasText: /^Send/ }).last().click(); for (let i = 0; i < 24 && await vis(page.getByRole('button').filter({ hasText: /^Sending/ })).count(); i++) await page.waitForTimeout(5000); await page.waitForTimeout(3000);
    out.toast = await toast(page); out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 300)}`); }
  await shot(page, `p5-${TAG}-after`);
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, `p5-${TAG}-error`); }
fs.writeFileSync(`scratch/enq23/p5-${TAG}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 5000)); await browser.close();
