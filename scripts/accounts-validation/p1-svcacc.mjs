// WRITE (empty setup, user OK): Service Accounts inline mapping
import { session, pick, shot, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
const M = [['Hotel', '5100', '4100'], ['Hotel Apartment', '5100', '4100'], ['Private Villa', '5100', '4100'], ['Resort', '5100', '4100'],
  ['Chauffeur Driven', '5110', '4110'], ['Self Drive', '5110', '4110'], ['Yacht Charter', '5120', '4120'],
  ['Attraction Ticket', '5120', '4120'], ['City Tour', '5120', '4120'], ['Cultural Experience', '5120', '4120'], ['Desert Safari', '5120', '4120'], ['Dhow Cruise', '5120', '4120'], ['Theme Park', '5120', '4120'], ['Water Activity', '5120', '4120'],
  ['Holiday Package', null, '4140'], ['Dinner Cruise', '5120', '4120'], ['Fine Dining', '5120', '4120'],
  ['Inter-city Transfer', '5110', '4110'], ['Private Transfer', '5110', '4110'], ['Shared Transfer', '5110', '4110'], ['UAE Tourist Visa', '5130', '4130']];
await page.goto('/servicetypeaccounts'); await page.waitForTimeout(10000);
const done = [];
for (const [svc, cost, rev] of M) {
  const row = page.locator('main tr').filter({ has: page.locator('td').nth(1).filter({ hasText: new RegExp('^' + svc + '$') }) }).first();
  for (const [i, acc] of [[0, cost], [1, rev]]) {
    if (!acc) continue;
    try {
      const rp = page.waitForResponse(r => /service-type-accounts|servicetypeaccount/i.test(r.url()) && ['POST', 'PUT'].includes(r.request().method()), { timeout: 30000 }).catch(() => null);
      await pick(page, row.locator('input[role=combobox]').nth(i), acc, new RegExp('^' + acc));
      const r = await rp; console.log(svc, i ? 'rev' : 'cost', acc, r ? r.status() : 'NO SAVE CALL');
      if (r && r.status() < 300) done.push(`${svc} ${i ? 'revenue' : 'cost'} ${acc}`);
      await page.waitForTimeout(1500);
    } catch (e) { console.log(svc, acc, 'ERR', String(e).split('\n')[0]); }
  }
}
await page.reload(); await page.waitForTimeout(10000); await shot(page, 'p1-serviceaccounts-after');
console.log('AFTER', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 300));
console.log('VALUES', JSON.stringify(await page.locator('main tr').evaluateAll(rs => rs.map(r => [...r.querySelectorAll('td')].map(td => td.querySelector('input')?.value ?? td.innerText).join(' | ')))));
addToBook({ event: 'SETUP', type: 'Service Accounts mapping', number: done.join('; '), lines: [] });
console.log(log.filter(l => /SENT/.test(l) && !/ai\//.test(l)).slice(0, 2).map(l => l.slice(0, 300)).join('\n'));
await browser.close();
