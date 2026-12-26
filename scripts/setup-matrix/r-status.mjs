// WRITE (matrix reservation only): ERP Reservation > Itinerary > Change Status > pick NEW status for all products > Save Changes. env ID NEW TAG
import { session, shot, clean, toast } from './lib.mjs';
const E = process.env; const vis = l => l.filter({ visible: true });
const ALLOWED = (process.env.ALLOWED_IDS || '849').split(','); if (!ALLOWED.includes(String(E.ID))) { console.log('guard: id not in matrix list'); process.exit(1); }
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1300 });
const out = { id: E.ID, new: E.NEW };
try {
  await page.goto('/reservations/' + E.ID); await page.waitForTimeout(12000);
  const head = clean(await vis(page.locator('main')).last().innerText()); if (!/Al Ras Heritage Inn|Kapoor|Sharma|Iyer|Rao|Nair|Menon|Joshi/.test(head)) throw Error('guard: not a matrix reservation');
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).last().click(); await page.waitForTimeout(5000);
  await vis(page.getByRole('button', { name: 'Change Status', exact: true })).last().click(); await page.waitForTimeout(2500);
  const d = vis(page.getByRole('dialog')).last(); const combo = d.locator('input[role=combobox]').first();
  await combo.click(); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: new RegExp('^' + E.NEW + '$') }).first().click(); await page.waitForTimeout(800);
  out.dialog = clean(await d.innerText()).slice(0, 600); await shot(page, (E.TAG || 'R-status') + '-dialog', false);
  const note = d.locator('textarea:not([aria-hidden=true]), input[placeholder*="note" i], input[placeholder*="reason" i]'); if (E.REASON && await note.count()) await note.first().fill(E.REASON);
  api.length = 0; await vis(d.getByRole('button', { name: /^Save( Changes| \d+ changes?)$/ })).last().click(); await page.waitForTimeout(3000);
  const d2 = vis(page.getByRole('dialog')); if (await d2.count()) { out.confirmDialog = clean(await d2.last().innerText()).slice(0, 600); await shot(page, (E.TAG || 'R-status') + '-confirm', false);
    const inp = d2.last().locator('textarea, input[type=text]'); if (await inp.count() && E.REASON) await inp.first().fill(E.REASON);
    const yes = vis(d2.last().getByRole('button')).filter({ hasNotText: /^(Cancel|Close|Back)$/ }).last(); if (await yes.count()) { out.pressed = await yes.innerText(); await yes.click(); await page.waitForTimeout(4000); } }
  out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.req.slice(0, 200)} => ${a.res.slice(0, 300)}`);
  await page.waitForTimeout(3000); out.after = clean(await vis(page.locator('main')).last().innerText()).split('Feedback').pop().slice(0, 800); await shot(page, (E.TAG || 'R-status') + '-after');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, (E.TAG || 'R-status') + '-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 4000)); await browser.close();
