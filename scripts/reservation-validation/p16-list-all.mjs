// 30 Dec READ-ONLY: read EVERY row of the Reservations list (all columns, 100 per page) to judge the quick filters:
// which bookings SHOULD be in Arriving Today / 7 Days / Travelling Now / Closed / Storefront, and are cancelled ones there (old KAN-391)?
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, log } = await start(1500, 1000);
const out = {};
const waitRows = async () => { await page.waitForTimeout(2500); for (let i = 0; i < 20; i++) { if (!(await vis(page.locator('main .MuiSkeleton-root')).count())) break; await page.waitForTimeout(1000); } };
await page.goto('/reservations'); await vis(page.getByRole('button', { name: /Add Reservation/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(4000);
await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(1000); const sa = vis(page.getByRole('button', { name: 'Show All' })).first(); if (await sa.count()) await sa.click(); await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
const sel = vis(page.locator('main').getByText('Rows per page:').locator('xpath=following::*[@role="combobox" or @aria-haspopup="listbox"][1]')).first(); await sel.click(); await page.waitForTimeout(800); await vis(page.getByRole('option', { name: '100', exact: true })).first().click(); await waitRows();
const headers = await vis(page.locator('main thead th')).evaluateAll(e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim())); out.headers = headers;
const rows = [];
for (let p = 0; p < 8; p++) { rows.push(...await vis(page.locator('main tbody tr')).evaluateAll((trs, h) => trs.map(tr => { const o = {}; [...tr.querySelectorAll('td')].forEach((td, i) => o[h[i] || 'c' + i] = td.innerText.replace(/\s+/g, ' ').trim()); o.store = !!tr.querySelector('td:first-child svg'); return o; }), headers));
  const nx = vis(page.getByRole('button', { name: 'Go to next page' })).first(); if (await nx.isDisabled()) break; await nx.click(); await waitRows(); }
out.count = rows.length;
const today = Date.parse('30 Dec 2026'); const d = s => Date.parse(s) || NaN; const in7 = today + 7 * 864e5;
const fmt = r => `${r.Ref}|${r.Status}|${r.Arrival}-${r.Departure}${r.store ? '|portal' : ''}`;
out.shouldArrivingToday = rows.filter(r => d(r.Arrival) === today).map(fmt);
out.shouldArriving7 = rows.filter(r => d(r.Arrival) >= today && d(r.Arrival) <= in7).map(fmt);
out.shouldTravellingNow = rows.filter(r => d(r.Arrival) <= today && d(r.Departure) >= today).map(fmt);
out.pastDeparture = rows.filter(r => d(r.Departure) < today).reduce((a, r) => (a[r.Status] = (a[r.Status] || 0) + 1, a), {});
out.pastDepartureSample = rows.filter(r => d(r.Departure) < today && !/Cancel/.test(r.Status)).slice(0, 15).map(fmt);
out.storefrontRows = rows.filter(r => r.store).length; out.storefrontSample = rows.filter(r => r.store).slice(0, 10).map(fmt);
out.statusCount = rows.reduce((a, r) => (a[r.Status] = (a[r.Status] || 0) + 1, a), {});
out.typeCount = rows.reduce((a, r) => (a[r.Type] = (a[r.Type] || 0) + 1, a), {});
out.currencyCount = rows.reduce((a, r) => (a[r.Currency] = (a[r.Currency] || 0) + 1, a), {});
out.refsDesc = rows.every((r, i) => i === 0 || rows[i - 1].Ref >= r.Ref);
out.dupRefs = rows.map(r => r.Ref).filter((x, i, a) => a.indexOf(x) !== i);
out.testNamed = rows.filter(r => /TEST|QA|dummy|asdf/i.test(r.Name + r.Agent)).map(r => `${r.Ref} ${r.Name} / ${r.Agent}`).slice(0, 20);
// restore default columns + rows per page for this context (local only)
out.blocked = log; fs.writeFileSync('scratch/res29/p16-list-all.json', JSON.stringify(out, null, 1)); fs.writeFileSync('scratch/res29/p16-list-all-rows.json', JSON.stringify(rows));
console.log(JSON.stringify(out, null, 1).slice(0, 8000));
await browser.close();
