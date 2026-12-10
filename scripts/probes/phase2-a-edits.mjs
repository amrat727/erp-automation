// Phase 2 (10 Dec 2026, DMC, approved by the user): itinerary checks on booking A while booking-flow waits (E2E_PAUSE_FILE).
//  KAN-208 grid + Service Detail photo, KAN-227 refund wording, KAN-220 hotel dates, KAN-218 manual line, KAN-216 Add to Itinerary cost.
//  Every line this script adds is removed again at the end, so the booking is back to the one hotel line before the money steps.
//   SHOTS=<folder> node scripts/probes/phase2-a-edits.mjs <reservationId> <yyyy-mm-dd activity date>
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const [RES, ACT_DATE] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || '.';
const log = [];
const { browser, page } = await open({ allowWrites: true, log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const shot = n => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
const api = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  return { status: r.status, json: j, text: t.slice(0, 400) };
};
const lines = async () => (await api('GET', `/reservations/${RES}/itinerary`)).json || [];
const results = {};
const openItin = async () => {
  await page.goto(`/reservations/${RES}`);
  await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 90000 }); await page.waitForTimeout(2500);
  await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(3000);
};

await openItin();
const start = await lines();
const hotel = start[0];
console.log('start lines:', JSON.stringify(start.map(l => ({ id: l.id, d: l.description, sell: l.amount, cost: l.cost, from: l.serviceDate, to: l.serviceEndDate, spid: l.supplierProductId, meal: l.mealPlanCode, status: l.status?.name ?? l.status }))));
console.log('hotel line keys:', Object.keys(hotel).join(','));

// KAN-208 / KAN-227: grid and the hotel's Service Detail
await shot('A-itinerary-grid');
console.log('grid header:', clean(await page.locator('main table:visible thead').last().innerText().catch(() => '')));
await page.locator('main table:visible tbody tr').first().locator('button').first().click().catch(() => {});
await page.waitForTimeout(3000);
const detail = clean(await page.locator('main').innerText());
const di = detail.indexOf('Cancellation');
console.log('KAN-227 wording:', JSON.stringify(detail.match(/(Non-refundable|Partially refundable|Fully refundable|Refundable[^.]{0,40})/g)), '|', detail.slice(Math.max(0, di - 200), di + 400));
console.log('KAN-208 images in detail:', await page.locator('main img:visible').count());
await shot('A-service-detail');

// KAN-220: Edit details - any date field? (look only, then Cancel)
const ed = page.getByRole('button', { name: 'Edit details' }).first();
if (await ed.count()) {
  await ed.click(); await page.waitForTimeout(2500);
  const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible, .MuiDrawer-paper:visible').last();
  const t = clean(await d.innerText().catch(() => ''));
  console.log('KAN-220 Edit details:', t.slice(0, 500), '| date-like fields:', await d.locator('input[placeholder*="DD"], input[type=date]').count());
  await shot('A-edit-details');
  await d.getByRole('button', { name: /^Cancel$/ }).click().catch(() => page.keyboard.press('Escape'));
}
// KAN-220: API date change with the SAME dates (nothing really changes if accepted)
const nights = Math.round((new Date(hotel.serviceEndDate) - new Date(hotel.serviceDate)) / 864e5);
const same = await api('PUT', `/reservations/${RES}/itinerary/${hotel.id}/contracted`, { supplierProductId: hotel.supplierProductId, serviceDate: String(hotel.serviceDate).slice(0, 10), nights, pax: { adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0, rooms: 1 }, mealPlanCode: hotel.mealPlanCode ?? 'BB' });
console.log('KAN-220 PUT contracted (same dates):', same.status, same.text.slice(0, 250));
const afterSame = (await lines()).find(l => l.id === hotel.id);
console.log('hotel after:', JSON.stringify({ sell: afterSame?.amount, cost: afterSame?.cost, from: afterSame?.serviceDate, to: afterSame?.serviceEndDate }));
results.kan220 = same.status;

// KAN-218: a manual service line, then removed
const man = await api('POST', `/reservations/${RES}/itinerary`, { kind: 1, serviceDate: String(hotel.serviceDate).slice(0, 10), serviceEndDate: String(hotel.serviceDate).slice(0, 10), description: 'Meet & greet at DXB arrivals', providerName: 'Desert Falcon Chauffeur Services', adultCount: 2, childCount: 0, infantCount: 0, amount: 150, currency: 'AED' });
console.log('KAN-218 manual line:', man.status, man.text.slice(0, 250));
results.kan218 = man.status;

// KAN-216: Product Search > Activity > Dubai City Tour > Add to Itinerary -> saved cost vs the offer's cost
await openItin();
await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click();
const panel = page.locator('main').locator('xpath=.//*[normalize-space(text())="Add product"]/ancestor::*[.//button[normalize-space(.)="Transfer"]][1]').first();
await panel.waitFor({ timeout: 30000 });
await panel.getByRole('button', { name: 'Activity', exact: true }).first().click(); await page.waitForTimeout(1000);
await page.getByPlaceholder('Enter destination').click(); await page.keyboard.type('Dubai', { delay: 60 });
await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
const date = page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).first();
await date.click(); await page.waitForTimeout(800);
if (!(await page.getByRole('gridcell').first().isVisible().catch(() => false))) await date.locator('xpath=..').getByRole('button').first().click();
const ad = new Date(ACT_DATE + 'T12:00:00'), now = new Date();
for (let i = 0; i < (ad.getFullYear() - now.getFullYear()) * 12 + ad.getMonth() - now.getMonth(); i++) await page.getByRole('button', { name: 'Next month' }).click();
await page.getByRole('gridcell', { name: String(ad.getDate()), exact: true }).first().click();
await page.getByRole('button', { name: 'Search Activities' }).click(); await page.waitForTimeout(12000);
const card = page.locator('main').getByText('Dubai City Tour - Half Day', { exact: true }).first().locator('xpath=ancestor::*[.//button[starts-with(normalize-space(.),"See ")]][1]');
await card.getByRole('button', { name: /See [0-9]+ option/ }).first().click(); await page.waitForTimeout(2500);
const addBtn = page.locator('main').getByRole('button', { name: /^(Add to Itinerary|Add)$/ }).first();
const optText = clean(await addBtn.locator('xpath=ancestor::*[contains(., "AED")][1]').innerText());
console.log('KAN-216 offer:', optText.slice(0, 400));
await shot('A-activity-offer');
const before = new Set((await lines()).map(l => l.id));
await addBtn.scrollIntoViewIfNeeded(); await addBtn.click(); await page.waitForTimeout(3000);
const dlg = page.locator('.MuiDialog-paper:visible').last();
if (await dlg.count()) { console.log('dialog:', clean(await dlg.innerText()).slice(0, 300)); await dlg.getByRole('button', { name: /^(Add( to Itinerary)?|Confirm|Save|Yes|OK|Continue|Add to Reservation)/i }).last().click(); await page.waitForTimeout(4000); }
const act = (await lines()).find(l => !before.has(l.id) && /City Tour/.test(l.description));
console.log('KAN-216 saved line:', JSON.stringify({ id: act?.id, sell: act?.amount, cost: act?.cost, status: act?.status?.name ?? act?.status }));
await openItin(); await shot('A-itinerary-with-extras');
results.kan216 = act ? { sell: act.amount, cost: act.cost } : null;

// put the booking back to the one hotel line
for (const l of (await lines()).filter(l => l.id !== hotel.id)) {
  const d = await api('DELETE', `/reservations/${RES}/itinerary/${l.id}`);
  console.log('remove added line', l.id, l.description, '->', d.status, d.text.slice(0, 150));
}
console.log('end lines:', JSON.stringify((await lines()).map(l => ({ id: l.id, d: l.description, sell: l.amount, cost: l.cost, status: l.status?.name ?? l.status }))));
console.log('RESULTS', JSON.stringify(results));
fs.writeFileSync(`${SHOTS}/A-edits-log.txt`, log.join('\n'));
await browser.close();
