// Helper (WRITES - deletes ONLY items whose name starts with "QA Auto"): removes leftover QA items from the Portal CMS lists, and shows what Delete asks / sends.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ allowWrites: true, log });
for (const s of ['offers', 'deals', 'slider']) {
  await page.goto(`/portal-cms/${s}`); await page.waitForTimeout(6000);
  for (let i = 0; i < 10; i++) {
    const open1 = page.locator('button[aria-label^="Open QA Auto"]').first();
    if (!(await open1.count())) break;
    const paper = open1.locator('xpath=..');
    console.log(s, 'deleting', await open1.getAttribute('aria-label'));
    await paper.hover();
    await paper.locator('button[aria-label=Delete]').click({ force: true });
    await page.waitForTimeout(2000);
    const dlg = page.locator('.swal2-popup:visible');
    if (await dlg.count()) { console.log('CONFIRM POPUP:', (await dlg.innerText()).replace(/s+/g, ' '), JSON.stringify(await dlg.locator('button:visible').allInnerTexts())); await page.locator('.swal2-confirm').click(); }
    await page.waitForTimeout(3500);
  }
  console.log(s, 'QA items left:', await page.locator('button[aria-label^="Open QA Auto"]').count());
}
console.log(log.filter(l => /SENT|->/.test(l)).map(l => l.slice(0, 200)).join('\n'));
await browser.close();
