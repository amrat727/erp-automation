// WRITE (user OK): itinerary line status Pending -> Confirmed (hotel confirmation no. if asked). node p1-confirmline.mjs <resId>:<confNo> ...
import { session, shot } from './post-lib.mjs';
const { browser, page, log } = await session();
for (const arg of process.argv.slice(2)) {
  const [RES, CONF] = arg.split(':');
  try {
    await page.goto(`/reservations/${RES}`); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
    await page.getByRole('tab', { name: /^Itinerary/ }).filter({ visible: true }).first().click(); await page.waitForTimeout(4000);
    const row = page.getByText('Courtyard Room').filter({ visible: true }).first().locator('xpath=ancestor::*[.//*[contains(normalize-space(.),"Pending")]][1]');
    await row.getByText('Pending', { exact: true }).first().click(); await page.waitForTimeout(1500);
    await page.locator('[role=menu]:visible, .MuiPopover-paper:visible').last().getByText('Confirmed', { exact: true }).click(); await page.waitForTimeout(3000);
    const dd = page.locator('.MuiDialog-paper:visible').last();
    if (await dd.count()) {
      console.log(RES, 'DIALOG', (await dd.innerText()).replace(/\s+/g, ' ').slice(0, 700));
      const inp = dd.locator('input[type=text]:visible, textarea:visible').first(); if (await inp.count() && CONF) await inp.fill(CONF);
      await shot(page, `p1-confirmline-${RES}-dialog`);
      await dd.getByRole('button', { name: /^(Confirm|Save|Yes|OK|Update|Change)/i }).last().click(); await page.waitForTimeout(6000);
    }
    await page.waitForTimeout(3000); await shot(page, `p1-confirmline-${RES}`);
  } catch (e) { console.log(RES, 'ERR', String(e).split('\n')[0]); await shot(page, `p1-confirmline-${RES}-error`); }
}
console.log(log.filter(l => /SENT|->/.test(l) && !/ai\/history|saved":true/.test(l)).map(l => l.slice(0, 300)).join('\n'));
await browser.close();
