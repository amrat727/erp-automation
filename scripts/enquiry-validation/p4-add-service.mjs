// Adds a service to a QUOTE or RESERVATION like a user: open it > Itinerary > Product Search > search > Add to Itinerary.
//   DOC=quotes|reservations ID=227 KIND=hotel|activity FROM=2027-02-10 TO=2027-02-14 (hotel) | DATE="11 Feb 2027" (activity)
//   PICK=regex of the hotel / activity name to prefer (first result otherwise) TAG=E1-hotel
import { session, shot, typeDate, clean } from './lib.mjs';
import fs from 'fs';
const { DOC = 'quotes', ID, KIND = 'hotel', FROM: FROM_S, TO: TO_S, DATE, PICK, TAG = `${DOC}-${ID}-${KIND}` } = process.env;
const { browser, page, log, api } = await session();
const vis = l => l.filter({ visible: true }); const out = { DOC, ID, KIND };
const TODAY = new Date(); const monthsAhead = d => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
try {
  await page.goto(`/${DOC}/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3000);
  await vis(page.getByRole('button', { name: 'Product Search' })).last().click(); await page.waitForTimeout(6000);
  out.searchUrl = page.url(); out.searchBanner = clean(await page.locator('main').last().innerText()).slice(0, 300);
  if (KIND === 'hotel') {
    const FROM = new Date(FROM_S + 'T12:00:00'), TO = new Date(TO_S + 'T12:00:00');
    await vis(page.getByPlaceholder('Enter city')).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
    await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
    await vis(page.getByPlaceholder('Check-in – Check-out')).first().click(); await page.waitForTimeout(800);
    for (let i = 0; i < monthsAhead(FROM); i++) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('gridcell', { name: String(FROM.getDate()), exact: true }).first().click();
    for (let i = 0; i < monthsAhead(TO) - monthsAhead(FROM); i++) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('gridcell', { name: String(TO.getDate()), exact: true }).first().click(); await page.waitForTimeout(800);
    if (await vis(page.getByPlaceholder('Select nationality')).count()) { const n = vis(page.getByPlaceholder('Select nationality')).first(); out.nationalityPrefill = await n.inputValue(); if (!out.nationalityPrefill) { await n.click(); await page.keyboard.type(process.env.NAT || 'India', { delay: 50 }); await page.waitForTimeout(1500); await page.getByRole('option', { name: new RegExp('^' + (process.env.NAT || 'India')) }).first().click(); } }
    out.paxShown = clean(await vis(page.locator('main')).last().innerText()).match(/\d+ (adults?|guests?|rooms?)[^\n]{0,40}/gi);
    const sr = page.waitForResponse(r => /\/hotel\/search/.test(r.url()), { timeout: 150000 });
    await page.getByRole('button', { name: 'Search Hotels' }).click(); out.searchStatus = (await sr).status(); await page.waitForTimeout(8000);
    await shot(page, `p4-${TAG}-results`);
    const names = await vis(page.locator('main h6, main h5, main [class*=title]')).allInnerTexts(); out.hotels = [...new Set(names.map(s => s.trim()).filter(s => s.length > 3))].slice(0, 25);
    const pickName = out.hotels.find(h => PICK && new RegExp(PICK, 'i').test(h)) || null; out.picked = pickName;
    const name = pickName ? vis(page.locator('main').getByText(pickName, { exact: true })).first() : null;
    const card = name ? name.locator('xpath=ancestor::*[.//button[normalize-space(.)="Add to Itinerary"] or .//button[starts-with(normalize-space(.),"See ")]][1]') : page.locator('main');
    const see = vis(card.getByRole('button', { name: /^See [0-9]+ rooms?/ })).first(); if (await see.count()) { await see.click(); await page.waitForTimeout(2500); }
    const btn = vis(card.getByRole('button', { name: 'Add to Itinerary', exact: true })).first();
    out.offer = clean(await btn.locator('xpath=ancestor::*[.//button[normalize-space(.)="Policy"]][1]').innerText().catch(() => '')).slice(0, 700);
    await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForTimeout(3000);
  } else {
    await vis(page.getByRole('button', { name: /^Activit/ })).first().click(); await page.waitForTimeout(3000);
    await vis(page.getByPlaceholder('Enter destination')).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
    await typeDate(page, vis(page.getByPlaceholder('DD MMM YYYY')).last(), DATE);
    const sr = page.waitForResponse(r => /activit/i.test(r.url()) && /search/i.test(r.url()), { timeout: 150000 });
    await page.getByRole('button', { name: 'Search Activities' }).click(); out.searchStatus = (await sr).status(); await page.waitForTimeout(9000);
    await shot(page, `p4-${TAG}-results`);
    out.results = clean(await vis(page.locator('main')).last().innerText()).slice(0, 2500);
    const hit = PICK ? vis(page.getByText(new RegExp(PICK, 'i'))).first() : null;
    const scope = hit && await hit.count() ? hit.locator('xpath=ancestor::*[.//button[contains(normalize-space(.),"Add to Itinerary") or starts-with(normalize-space(.),"Select") or starts-with(normalize-space(.),"See ")]][1]') : page;
    out.picked = hit && await hit.count() ? await hit.innerText() : '(first result)';
    const see = vis(scope.getByRole('button', { name: /^(See|Select|View) / })).first(); if (await see.count()) { await see.click(); await page.waitForTimeout(3000); }
    await vis(page.getByRole('button', { name: 'Add to Itinerary' })).first().click(); await page.waitForTimeout(3000);
  }
  const dd = page.locator('.MuiDialog-paper:visible').last();
  if (await dd.count()) { out.addDialog = clean(await dd.innerText()).slice(0, 1200); await shot(page, `p4-${TAG}-add-dialog`); await dd.getByRole('button', { name: /^(Add( to Itinerary| to Quote)?|Confirm|Save|Yes|OK|Continue)/i }).last().click().catch(e => out.dlgErr = e.message.slice(0, 100)); }
  await page.waitForTimeout(12000); out.afterUrl = page.url();
  out.saves = api.filter(c => !/search/i.test(c.url)).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 300)}`);
  await page.goto(`/${DOC}/${ID}`); await page.waitForTimeout(10000); await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
  await shot(page, `p4-${TAG}-itinerary`); out.itinerary = clean(await vis(page.locator('main')).last().innerText()).split('Itinerary').pop().slice(0, 1500);
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, `p4-${TAG}-error`); }
fs.writeFileSync(`scratch/enq23/p4-${TAG}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify({ ...out, results: out.results?.slice(0, 800) }, null, 1).slice(0, 6000)); await browser.close();
