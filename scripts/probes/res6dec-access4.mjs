// 6 Dec 2026 (READ-ONLY): Agent > Access > Products - tooltip / state of "Flight + Accommodation" and "Multi-center" (orange eye-off icon) on QA agent 496. Edit opened, nothing saved (probe-lib blocks writes), then Cancel.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
await page.goto('/agents/496/overview'); await page.waitForTimeout(9000); await page.getByRole('tab', { name: 'Access' }).first().click(); await page.waitForTimeout(4000);
if (!/QA Auto Agent E2E/.test(await page.locator('main').innerText())) { console.log('not QA agent'); process.exit(1); }
const sec = page.locator('main').getByText('Products', { exact: true }).first().locator('xpath=ancestor::*[contains(@class,"MuiPaper") or contains(@class,"Card")][1]');
for (const n of ['Flight + Accomm', 'Multi-center', 'Hotel']) {
  const it = page.locator('main').getByText(n, { exact: false }).first();
  const box = it.locator('xpath=..');
  console.log(n, 'html:', (await box.evaluate(e => e.outerHTML)).replace(/class="[^"]*"/g, '').replace(/<path[^>]*>/g, '').slice(0, 700));
  await it.hover(); await page.waitForTimeout(1200);
  console.log(n, 'tooltip:', clean(await page.locator('[role=tooltip]:visible').allInnerTexts().then(a => a.join(' | '))));
  const icon = box.locator('svg').last(); await icon.hover().catch(() => {}); await page.waitForTimeout(1200);
  console.log(n, 'icon tooltip:', clean(await page.locator('[role=tooltip]:visible').allInnerTexts().then(a => a.join(' | '))));
  await page.mouse.move(5, 5);
}
await page.locator('main').getByRole('button', { name: 'Edit', exact: true }).first().click(); await page.waitForTimeout(2000);
console.log('edit count:', clean(await page.locator('main').innerText()).match(/\d+ of \d+ on/)?.[0]);
const fa = page.locator('main').getByText(/^Flight \+ Accomm/).first();
await fa.click(); await page.waitForTimeout(1000);
console.log('after click F+A count:', clean(await page.locator('main').innerText()).match(/\d+ of \d+ on/)?.[0], '| tooltip/snack:', clean(await page.locator('[role=tooltip]:visible, .MuiSnackbar-root, .Toastify__toast').allInnerTexts().then(a => a.join(' | '))));
await page.screenshot({ path: 'screenshots/res6dec/access-fa-click.png' });
await page.locator('main').getByRole('button', { name: 'None', exact: true }).first().click().catch(e => console.log('None btn', e.message.slice(0, 60))); await page.waitForTimeout(1000);
console.log('after None count:', clean(await page.locator('main').innerText()).match(/\d+ of \d+ on/)?.[0]);
await page.screenshot({ path: 'screenshots/res6dec/access-none.png' });
await page.locator('main').getByRole('button', { name: 'Cancel', exact: true }).first().click();
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
