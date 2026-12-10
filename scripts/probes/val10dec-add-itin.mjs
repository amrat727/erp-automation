// 10 Dec 2026 validation (DMC, realistic booking, user OK for bookings): reservation > Itinerary > Product Search > "Add to Itinerary".
//  KAN-221: do transfer results offer "Add to Itinerary" (not only Book Now)? If yes, add one and compare its saved cost with the offer.
//  KAN-216: add a hotel room with "Add to Itinerary" -> is the saved cost the contract cost shown on the offer (not cost = sell)?
//  Every line this script adds is removed again at the end (DELETE /reservations/{id}/itinerary/{line}), so the booking is back to its own line.
//   SHOTS=<folder> node scripts/probes/val10dec-add-itin.mjs <reservationId> <yyyy-mm-dd check-in> <yyyy-mm-dd check-out>
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const [RES, CI_S, CO_S] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || '.';
const HOTEL = process.env.HOTEL || 'Rove Downtown';
const log = [];
const { browser, page } = await open({ allowWrites: true, log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const money = s => Number(String(s).replace(/,/g, ''));
const shot = n => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }).catch(() => {});
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
const api = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  return { status: r.status, json: j, text: t.slice(0, 400) };
};
const lines = async () => (await api('GET', `/reservations/${RES}/itinerary`)).json || [];
const CI = new Date(CI_S + 'T12:00:00'), CO = new Date(CO_S + 'T12:00:00'), TODAY = new Date();
const monthsAhead = d => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
const pickDates = async (from, to) => {
  for (let i = 0; i < monthsAhead(from); i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(from.getDate()), exact: true }).first().click();
  if (to) { for (let i = 0; i < monthsAhead(to) - monthsAhead(from); i++) await page.getByRole('button', { name: 'Next month' }).click(); await page.getByRole('gridcell', { name: String(to.getDate()), exact: true }).first().click(); }
};
const panel = () => page.locator('main').locator('xpath=.//*[normalize-space(text())="Add product"]/ancestor::*[.//button[normalize-space(.)="Transfer"]][1]').first();
const openPanel = async tab => {
  await page.goto(`/reservations/${RES}`);
  await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
  await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(2500);
  await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click();
  await panel().waitFor({ timeout: 30000 });
  await panel().getByRole('button', { name: tab, exact: true }).first().click(); await page.waitForTimeout(1000);
};
/** clicks "Add to Itinerary" (confirms a dialog if one opens) and returns the new itinerary line */
const addToItinerary = async (btn, label) => {
  const before = new Set((await lines()).map(x => x.id));
  await btn.scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 250);
  await btn.click({ timeout: 15000 }).catch(() => btn.dispatchEvent('click'));
  await page.waitForTimeout(3000);
  const d = page.locator('.MuiDialog-paper:visible').last();
  if (await d.count()) {
    console.log(`${label} dialog: ${clean(await d.innerText()).slice(0, 600)}`);
    await shot(`${label}-dialog`);
    await d.getByRole('button', { name: /^(Add( to Itinerary)?|Confirm|Save|Yes|OK|Continue|Add to Reservation)/i }).last().click();
  }
  for (let i = 0; i < 20; i++) { const l = (await lines()).find(x => !before.has(x.id)); if (l) return l; await page.waitForTimeout(3000); }
  return null;
};
const results = {};
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const run = async (k, fn) => { if (ONLY.length && !ONLY.includes(k)) return; console.log(`\n===== ${k}`); try { await fn(); } catch (e) { console.log(`${k} ERROR: ${String(e).split('\n')[0]}`); await shot(`${k}-error`); } };

await page.goto('/reservations'); for (let i = 0; i < 30 && !base; i++) await page.waitForTimeout(1000);
const start = await lines();
console.log('start lines:', JSON.stringify(start.map(l => ({ id: l.id, d: l.description, sell: l.amount, cost: l.cost }))));

await run('KAN-221', async () => {
  await openPanel('Transfer');
  await panel().getByRole('button', { name: 'Arrival', exact: true }).first().click({ timeout: 5000 }).catch(() => {});
  await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
  for (const [lbl, want] of [[/^Pickup/, /DXB|Airport/], [/^Drop-off/, /Downtown|Marina|Palm/]]) {
    const f = page.getByLabel(lbl).filter({ visible: true }).first();
    await f.click(); await page.waitForTimeout(1200);
    console.log(lbl, 'options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)).slice(0, 300));
    await page.getByRole('option', { name: want }).first().click();
    console.log(lbl, '=', await f.inputValue());
  }
  const date = page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).first();
  await date.click(); await page.waitForTimeout(800);
  if (!(await page.getByRole('gridcell').first().isVisible().catch(() => false))) await date.locator('xpath=..').getByRole('button').first().click();
  await pickDates(CI);
  await page.getByRole('button', { name: 'Search Transfers' }).click(); await page.waitForTimeout(15000);
  const main = clean(await page.locator('main').innerText());
  const i = main.indexOf('transfer');
  console.log('results text:', main.slice(Math.max(0, i - 100), i + 900));
  const btns = (await page.locator('main button:visible').allInnerTexts()).map(clean).filter(b => /Book|Add to Itinerary|Details|Policy/.test(b));
  console.log('buttons on transfer results:', JSON.stringify(btns));
  await shot('KAN-221-transfer-cards');
  const addAll = page.locator('main button:visible').filter({ hasText: /^\s*Add to Itinerary\s*$/ });
  const add = addAll.first();
  results.kan221 = { addButtons: await addAll.count(), buttons: btns };
  if (results.kan221.addButtons) {
    const card = clean(await add.locator('xpath=ancestor::*[contains(., "AED")][1]').innerText());
    console.log('transfer card:', card.slice(0, 500));
    const cost = card.match(/Cost AED ([0-9,.]+)/);
    const line = await addToItinerary(add, 'KAN-221');
    console.log('KAN-221 saved line:', JSON.stringify(line && { id: line.id, d: line.description, kind: line.kind, sell: line.amount, cost: line.cost, status: line.status?.name ?? line.status, date: line.serviceDate }));
    results.kan221.line = line && { sell: line.amount, cost: line.cost, offerCost: cost ? money(cost[1]) : null, d: line.description };
  }
});

await run('KAN-216', async () => {
  await openPanel('Hotel');
  await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
  await page.getByPlaceholder('Check-in – Check-out').click();
  await pickDates(CI, CO);
  for (const s of ['TBO Holidays', 'HotelBeds']) { const chip = panel().getByRole('button', { name: s, exact: true }); if (await chip.isVisible({ timeout: 2000 }).catch(() => false)) await chip.click(); }
  const sr = page.waitForRequest(r => /\/hotel\/search/.test(r.url()) && r.method() === 'POST', { timeout: 60000 });
  await page.getByRole('button', { name: 'Search Hotels' }).click();
  console.log('hotel search:', (await sr).postData()?.slice(0, 300));
  const card = page.locator('main').getByText(HOTEL, { exact: true }).first().locator('xpath=ancestor::*[.//button[normalize-space(.)="Add to Itinerary"] or .//button[starts-with(normalize-space(.),"See ")]][1]');
  await card.waitFor({ timeout: 120000 });
  const see = card.getByRole('button', { name: /^See [0-9]+ rooms?/ });
  if (await see.isVisible().catch(() => false)) { await see.click(); await page.waitForTimeout(2000); }
  const btn = card.getByRole('button', { name: 'Add to Itinerary', exact: true }).first();
  const room = clean(await btn.locator('xpath=ancestor::*[.//button[normalize-space(.)="Policy"]][1]').innerText().catch(() => btn.locator('xpath=ancestor::*[contains(., "AED")][1]').innerText()));
  console.log('room offered:', room.slice(0, 600));
  await shot('KAN-216-room-offer');
  const price = room.match(/AED ([0-9,.]+) \d+ nights?/), cost = room.match(/Cost AED ([0-9,.]+)/);
  const line = await addToItinerary(btn, 'KAN-216');
  console.log('KAN-216 saved line:', JSON.stringify(line && { id: line.id, d: line.description, sell: line.amount, cost: line.cost, status: line.status?.name ?? line.status, from: line.serviceDate, to: line.serviceEndDate, spid: line.supplierProductId }));
  results.kan216 = { offerPrice: price ? money(price[1]) : null, offerCost: cost ? money(cost[1]) : null, line: line && { sell: line.amount, cost: line.cost } };
  await page.goto(`/reservations/${RES}`); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(2000);
  await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(3000);
  console.log('itinerary footer:', clean(await page.locator('main').innerText()).match(/(Total|Margin)[^|]{0,200}/g)?.slice(-3));
  await shot('KAN-216-itinerary-with-added-hotel');
});

// put the booking back to its own line(s)
const keep = new Set(start.map(l => l.id));
for (const l of (await lines()).filter(l => !keep.has(l.id))) {
  const d = await api('DELETE', `/reservations/${RES}/itinerary/${l.id}`);
  console.log('remove added line', l.id, l.description, '->', d.status, d.text.slice(0, 150));
}
console.log('end lines:', JSON.stringify((await lines()).map(l => ({ id: l.id, d: l.description, sell: l.amount, cost: l.cost, status: l.status?.name ?? l.status }))));
console.log('RESULTS', JSON.stringify(results));
fs.writeFileSync(`${SHOTS}/add-itin-log.txt`, log.join('\n'));
await browser.close();
