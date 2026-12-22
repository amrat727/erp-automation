// WRITE (own agent 819, created by us 14 Dec): Access > Products > Edit > switch on "Hotel" > Save
import { session, shot } from './post-lib.mjs';
const { browser, page, log } = await session();
await page.goto('/agents/819'); await page.waitForTimeout(10000);
await page.getByRole('tab', { name: /^Access/ }).click(); await page.waitForTimeout(6000);
const main = page.locator('main');
await main.getByRole('button', { name: /^Edit$/ }).first().click(); await page.waitForTimeout(2500);
const cb = main.getByRole('checkbox', { name: 'Hotel', exact: true }).first(); console.log('found', await cb.count(), 'checked', await cb.isChecked());
if (!(await cb.isChecked())) await cb.click(); await page.waitForTimeout(800);
await main.getByRole('button', { name: /^Save/ }).first().click(); await page.waitForTimeout(7000);
console.log((await main.innerText()).replace(/\s+/g, ' ').match(/Products \d+ of \d+ on.{0,300}/)?.[0]);
await shot(page, 'p1-agent819-hotel-access');
console.log(log.filter(l => /SENT|->/.test(l) && !/ai\/history|saved":true/.test(l)).map(l => l.slice(0, 250)).join('\n'));
await browser.close();
