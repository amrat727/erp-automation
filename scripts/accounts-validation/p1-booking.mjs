// WRITE (user OK): create a realistic reservation on the ERP screens and add our own hotel (Bastakiya Courtyard) from Product Search.
//  node p1-booking.mjs <event> "<agent>" <currencyText> "<name>" <yyyy-mm-dd from> <yyyy-mm-dd to> "<lead guest>"
import { session, shot, addToBook } from './post-lib.mjs';
import fs from 'fs';
const [EV, AGENT, CUR, NAME, FROM_S, TO_S, LEAD] = process.argv.slice(2);
const { browser, page, log } = await session();
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async (m, p) => { const r = await fetch(base + p, { method: m, headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
const TODAY = new Date(), FROM = new Date(FROM_S + 'T12:00:00'), TO = new Date(TO_S + 'T12:00:00');
const monthsAhead = d => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
const pickDates = async (from, to) => {
  for (let i = 0; i < monthsAhead(from); i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(from.getDate()), exact: true }).first().click();
  for (let i = 0; i < monthsAhead(to) - monthsAhead(from); i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(to.getDate()), exact: true }).first().click();
};
const out = { event: EV };
try {
  await page.goto('/reservations/new'); await page.waitForTimeout(9000);
  const d = page.locator('main');
  await d.getByPlaceholder('Arrival – Departure').click(); await page.waitForTimeout(800); await pickDates(FROM, TO); await page.keyboard.press('Escape').catch(() => {});
  await page.getByPlaceholder('Agent', { exact: true }).filter({ visible: true }).first().click(); await page.keyboard.type(AGENT.slice(0, 14), { delay: 50 }); await page.waitForTimeout(2500);
  await page.getByRole('option', { name: AGENT }).first().click(); await page.waitForTimeout(2000);
  const cur = page.getByPlaceholder(/Select an agent first|Currency/).filter({ visible: true }).first(); await cur.click(); await page.waitForTimeout(1200);
  console.log('currency options', (await page.getByRole('option').allInnerTexts()).join(' | '));
  await page.getByRole('option', { name: new RegExp(CUR) }).first().click(); await page.waitForTimeout(800);
  await page.getByPlaceholder('Reservation Name', { exact: true }).filter({ visible: true }).first().fill(NAME);
  const ex = page.getByPlaceholder('Exchange Type', { exact: true }).filter({ visible: true }).first(); if (!(await ex.inputValue())) { await ex.click(); await page.waitForTimeout(1200); console.log('exch options', (await page.getByRole('option').allInnerTexts()).join(' | ')); await page.getByRole('option', { name: 'Corporate Rate' }).first().click(); }
  if (LEAD) await page.getByPlaceholder('Actual Name').filter({ visible: true }).first().fill(LEAD);
  await shot(page, `p1-${EV}-reservation-form`);
  console.log('FORM', clean(await d.innerText()).slice(0, 700));
  const rp = page.waitForResponse(r => /\/reservations(\?|$)/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 });
  await page.getByRole('button', { name: 'Save', exact: true }).filter({ visible: true }).last().click(); const r = await rp; const t = await r.text(); console.log('RES SAVE', r.status(), t.slice(0, 300));
  let j; try { j = JSON.parse(t); } catch {} out.resId = typeof j === 'number' ? j : j?.id ?? j?.reservationId ?? j?.data?.id;
  await page.waitForTimeout(8000); console.log('URL', page.url());
  if (!out.resId) { const m = page.url().match(/reservations\/(\d+)/); if (m) out.resId = +m[1]; }
  const res = await api('GET', `/reservations/${out.resId}`); out.ref = res?.referenceNo ?? res?.reference ?? res?.ref ?? res?.data?.referenceNo; console.log('RES', out.resId, out.ref, JSON.stringify(res).slice(0, 300));
  // Itinerary > Product Search > Hotel
  const panel = () => page.locator('main').locator('xpath=.//*[normalize-space(text())="Add product"]/ancestor::*[.//button[normalize-space(.)="Transfer"]][1]').first();
  await page.goto(`/reservations/${out.resId}`); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
  await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(2500);
  await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click(); await panel().waitFor({ timeout: 30000 });
  await panel().getByRole('button', { name: 'Hotel', exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
  const dr = page.getByPlaceholder('Check-in – Check-out').filter({ visible: true }).first(); const v = await dr.inputValue(); console.log('dates prefilled', v);
  if (!v) { await dr.click(); await pickDates(FROM, TO); }
  for (const s of ['TBO Holidays', 'HotelBeds']) { const chip = panel().getByRole('button', { name: s, exact: true }); if (await chip.isVisible({ timeout: 2000 }).catch(() => false)) await chip.click(); }
  await page.getByRole('button', { name: 'Search Hotels' }).click();
  const card = page.locator('main').getByText('Bastakiya Courtyard Hotel', { exact: true }).first().locator('xpath=ancestor::*[.//button[normalize-space(.)="Add to Itinerary"] or .//button[starts-with(normalize-space(.),"See ")]][1]');
  await card.waitFor({ timeout: 150000 });
  const see = card.getByRole('button', { name: /^See [0-9]+ rooms?/ }); if (await see.isVisible().catch(() => false)) { await see.click(); await page.waitForTimeout(2500); }
  await shot(page, `p1-${EV}-hotel-offer`);
  const btn = card.getByRole('button', { name: 'Add to Itinerary', exact: true }).first();
  out.offer = clean(await btn.locator('xpath=ancestor::*[.//button[normalize-space(.)="Policy"]][1]').innerText().catch(() => '')).slice(0, 600); console.log('OFFER', out.offer);
  await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForTimeout(3000);
  const dd = page.locator('.MuiDialog-paper:visible').last();
  if (await dd.count()) { console.log('ADD DIALOG', clean(await dd.innerText()).slice(0, 600)); await shot(page, `p1-${EV}-add-dialog`); await dd.getByRole('button', { name: /^(Add( to Itinerary)?|Confirm|Save|Yes|OK|Continue)/i }).last().click(); }
  await page.waitForTimeout(12000);
  out.lines = ((await api('GET', `/reservations/${out.resId}/itinerary`)) || []).map(l => ({ id: l.id, d: l.description, sell: l.amount, cost: l.cost, status: l.status?.name ?? l.status, from: l.serviceDate, to: l.serviceEndDate, supplier: l.supplierName }));
  console.log('LINES', JSON.stringify(out.lines));
  await page.goto(`/reservations/${out.resId}`); await page.waitForTimeout(10000); await shot(page, `p1-${EV}-reservation`);
  console.log('PAGE', clean(await page.locator('main').innerText()).slice(0, 1200));
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, `p1-${EV}-error`); }
fs.writeFileSync(`scratch/acct22/${EV}-booking.json`, JSON.stringify(out, null, 1));
fs.writeFileSync(`scratch/acct22/${EV}-booking-log.txt`, log.join('\n'));
await browser.close();
