// WRITE (empty setup, user OK): Finance > Configuration > Realization > Add
import { session, pick, shot, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
const R = [['ENBD-AED-TT', 'Bank transfer - Emirates NBD AED', '1110'], ['ENBD-AED-CHQ', 'Cheque - Emirates NBD AED', '1110'], ['ENBD-USD-TT', 'Bank transfer - Emirates NBD USD', '1120'], ['PC-DXB', 'Cash - Petty cash Dubai office', '1010']];
for (const [code, desc, acc] of R) {
  try {
    await page.goto('/realizations'); await page.waitForTimeout(7000);
    await page.getByRole('button', { name: 'Add Realization' }).click(); await page.waitForTimeout(3000);
    const d = page.locator('[role=dialog]:visible').last();
    await d.getByPlaceholder('e.g. PCR').fill(code); await d.getByPlaceholder('e.g. Petty Cash Receivable').fill(desc);
    await d.getByPlaceholder('Select receivable / Payable').click(); await page.getByRole('option', { name: 'Both' }).click();
    await pick(page, d.getByPlaceholder('Bank or cash account'), acc, new RegExp('^' + acc));
    const rp = page.waitForResponse(r => /realiz/i.test(r.url()) && ['POST', 'PUT'].includes(r.request().method()));
    await d.getByRole('button', { name: 'Save' }).click(); const r = await rp; console.log(code, r.status(), (await r.text()).slice(0, 200));
    await page.waitForTimeout(3000);
  } catch (e) { console.log(code, 'ERR', String(e).split('\n')[0]); await shot(page, `p1-realiz-${code}-error`); }
}
await page.goto('/realizations'); await page.waitForTimeout(7000); await shot(page, 'p1-realizations-after');
console.log((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 900));
addToBook({ event: 'SETUP', type: 'Realization modes created', number: R.map(r => r[0]).join(', '), lines: [] });
await browser.close();
