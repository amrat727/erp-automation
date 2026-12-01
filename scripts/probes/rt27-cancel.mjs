// Retest 27 Nov 2026: cancel the QA reservation (only "QA Auto Lead ..." reservations) and record
//  KAN-146 a confirmation ("Are you sure?" + charge) before cancelling, KAN-147 the hotel line and money after,
//  KAN-174 allotment active holds before / after.  Only the status change goes through.
//   node scripts/probes/rt27-cancel.mjs 25
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const ID = process.argv[2];
const { browser, page } = await open({ allow: /reservation|status|cancel|service/i });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const D = 'screenshots/rt27'; fs.mkdirSync(D, { recursive: true });
const holds = () => page.evaluate(async () => {
  const host = [...performance.getEntriesByType('resource')].map(e => e.name).find(u => /pilottest/.test(u)) || '';
  const base = host.slice(0, host.indexOf('/', host.indexOf('pilottest')));
  const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const d = await (await fetch(base + '/dashboard/ops/allotments', { headers: { Authorization: 'Bearer ' + tok } })).json();
  return { activeHolds: d.activeHolds, used: d.used, holds: (d.holds || d.activeHoldList || []).length };
});
const tab = async n => { await page.goto(`/reservations/${ID}`); await page.getByRole('tab', { name: new RegExp('^' + n) }).first().click({ timeout: 90000 }); await page.waitForTimeout(3000); return clean(await page.locator('main').innerText()); };

const sum = await tab('Summary');
if (!/QA Auto Lead/.test(sum)) throw new Error('not a QA reservation - stop');
console.log('holds before cancel:', JSON.stringify(await holds()));
const itin = await tab('Itinerary');
console.log('itinerary before:', itin.slice(itin.indexOf('Itinerary'), itin.indexOf('Itinerary') + 500));
await page.locator('main').getByRole('button', { name: /^Change status$/i }).or(page.locator('main').getByText(/^Change status$/i)).first().click();
await page.waitForTimeout(1000);
// build of 27 Nov 2026: "Change Service Statuses" dialog - pick the new status per service, then "Save Changes"
const sd = page.locator('[role=dialog]:visible').last();
const req = page.waitForRequest(r => /pilottest/.test(r.url()) && !['GET', 'OPTIONS'].includes(r.method()) && !/hubs/.test(r.url()), { timeout: 60000 }).catch(() => null);
const pick = sd.getByRole('combobox').last();
console.log('new status control:', await pick.evaluate(e => e.outerHTML.slice(0, 200)).catch(() => 'none'));
await pick.click();
await page.waitForTimeout(800);
console.log('status options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
await page.getByRole('option', { name: /^Cancell?ed$/ }).first().click();
await page.waitForTimeout(800);
console.log('dialog after choosing Cancelled:', clean(await sd.innerText()));
await page.screenshot({ path: `${D}/KAN-146-cancel-step1.png` });
await sd.getByRole("button", { name: /^Save( changes?| \d+ changes?)$/i }).click();
await page.waitForTimeout(2500);
const early = await Promise.race([req, new Promise(r => setTimeout(() => r(null), 300))]);
const dlg = page.locator('[role=dialog]:visible').last();
const asked = (await dlg.isVisible().catch(() => false)) && !/Change Service Statuses/.test(await dlg.innerText().catch(() => ''));
console.log('KAN-146 second confirmation shown:', asked, '| request already sent:', !!early);
if (asked) {
  console.log('confirmation:', clean(await dlg.innerText()));
  await page.screenshot({ path: `${D}/KAN-146-cancel-confirmation.png` });
  await dlg.getByRole('button', { name: /^(Yes|Confirm|Cancel booking|Cancel reservation|Cancel Reservation|Yes, Cancel)/i }).first().click();
}
const sent = await req;
console.log('cancel request:', sent ? `${sent.method()} ${sent.url().replace(/^.*?pilottest[^/]*/, '')} -> ${(await sent.response())?.status()}` : 'none');
await page.waitForTimeout(4000);
const itin2 = await tab('Itinerary');
console.log('KAN-147 itinerary after:', itin2.slice(itin2.indexOf('Itinerary'), itin2.indexOf('Itinerary') + 600));
await page.screenshot({ path: `${D}/KAN-147-itinerary-after-cancel.png`, fullPage: true });
const acc = await tab('Accounting');
console.log('KAN-147 accounting after:', acc.slice(acc.indexOf('Accounting'), acc.indexOf('Accounting') + 900));
await page.screenshot({ path: `${D}/KAN-147-accounting-after-cancel.png`, fullPage: true });
console.log('KAN-174 holds after cancel:', JSON.stringify(await holds()));
await browser.close();
