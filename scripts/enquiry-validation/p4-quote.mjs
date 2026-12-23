// From an enquiry: Create Quote (or Create Reservation) through its dialog like a user. KIND=quote|reservation REF=ENQ-000030
//   NAME, ARR, DEP (DD MMM YYYY, reservation only), AGENT (only if not prefilled)
import { session, shot, rec, toast, clean, pick, typeDate } from './lib.mjs';
import fs from 'fs';
const REF = process.env.REF, KIND = process.env.KIND || 'quote', BTN = KIND === 'quote' ? 'Create Quote' : 'Create Reservation';
const { browser, page, log, api } = await session({ allowWrites: !process.env.BLOCK });
const vis = l => l.filter({ visible: true }); const out = { ref: REF, kind: KIND };
try {
  await page.goto('/enquiries'); await page.waitForTimeout(9000);
  await vis(page.getByRole('tab', { name: /^All/ })).first().click(); await page.waitForTimeout(4000);
  await vis(page.locator('tbody tr')).filter({ hasText: REF }).first().click();
  const b = vis(page.getByRole('button').filter({ hasText: new RegExp(`^${BTN}$`) })).first(); await b.waitFor({ timeout: 90000 }); await b.click(); await page.waitForTimeout(4000);
  const d = page.locator('[role=dialog]').filter({ visible: true }).last();
  out.prefill = await d.locator('input').evaluateAll(els => els.map(e => `${e.getAttribute('placeholder') || e.getAttribute('aria-label') || ''}=${e.value}`));
  out.dialog = clean(await d.innerText());
  const inputs = d.locator('input');
  if (process.env.AGENT) await pick(page, inputs.nth(0), process.env.AGENT, new RegExp(process.env.AGENT));
  for (let i = 1; i <= 2; i++) if (!(await inputs.nth(i).inputValue())) await pick(page, inputs.nth(i), '', /./);
  if (process.env.NAME) { await inputs.nth(3).fill(process.env.NAME); }
  if (KIND === 'reservation') { const dts = d.getByPlaceholder('DD MMM YYYY'); if (process.env.ARR && (await dts.nth(0).inputValue()) !== process.env.ARR) await typeDate(page, dts.nth(0), process.env.ARR); if (process.env.DEP && (await dts.nth(1).inputValue()) !== process.env.DEP) await typeDate(page, dts.nth(1), process.env.DEP); }
  out.filled = await d.locator('input').evaluateAll(els => els.map(e => e.value));
  await d.screenshot({ path: `reports/Enquiry-Validation/shots/p4-${REF}-${KIND}-dialog.png` });
  const n0 = api.length;
  await d.getByRole('button').filter({ hasText: new RegExp(`^${BTN}$`) }).click(); await page.waitForTimeout(10000);
  out.toast = await toast(page); out.url = page.url(); out.dialogStillOpen = await d.isVisible().catch(() => false);
  if (out.dialogStillOpen) out.dialogAfter = clean(await d.innerText());
  out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 700)}`);
  const post = api.slice(n0).find(c => c.m === 'POST' && c.status < 300 && /quotes|reservations/.test(c.url));
  if (post && !process.env.BLOCK) { let j = {}; try { j = JSON.parse(post.res); } catch {} rec({ type: KIND + ' from ' + REF, id: j.id ?? j.quoteId ?? j.reservationId, ref: j.quoteNo ?? j.reference ?? j.ref ?? j.code, url: page.url() }); }
  await shot(page, `p4-${REF}-${KIND}-after`);
  out.after = clean(await page.locator('main').last().innerText()).slice(0, 2500);
} catch (e) { out.error = e.message.slice(0, 400); await shot(page, `p4-${REF}-${KIND}-error`); }
fs.writeFileSync(`scratch/enq23/p4-${REF}-${KIND}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify({ ...out, after: out.after?.slice(0, 1200) }, null, 1).slice(0, 6000)); await browser.close();
