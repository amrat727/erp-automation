// WRITE (user OK): reservation header status chip "Pending" -> Confirmed. node p1-confirm.mjs <resId>...
import { session, shot } from './post-lib.mjs';
const { browser, page, log } = await session();
for (const RES of process.argv.slice(2)) {
  try {
    await page.goto(`/reservations/${RES}`); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
    await page.getByRole('button', { name: /Pending/ }).filter({ visible: true }).first().click(); await page.waitForTimeout(2000);
    const opts = [await page.locator('[role=menu]:visible, .MuiPopover-paper:visible').last().innerText().catch(()=>'')]; console.log(RES, 'OPTIONS', opts.join(' | '));
    const o = page.locator('[role=menu]:visible, .MuiPopover-paper:visible').last().getByText('Confirmed', { exact: true }).first();
    await o.click(); await page.waitForTimeout(3000);
    const dd = page.locator('.MuiDialog-paper:visible').last();
    if (await dd.count()) { console.log(RES, 'DIALOG', (await dd.innerText()).replace(/\s+/g, ' ').slice(0, 600)); await shot(page, `p1-confirm-${RES}-dialog`); await dd.getByRole('button', { name: /^(Confirm|Yes|OK|Save|Change)/i }).last().click(); await page.waitForTimeout(6000); }
    await page.reload(); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
    console.log(RES, 'STATUS NOW', JSON.stringify(await page.getByRole('button', { name: /Pending|Confirmed|On Request|Held/ }).filter({ visible: true }).allInnerTexts()));
    await shot(page, `p1-confirm-${RES}`);
  } catch (e) { console.log(RES, 'ERR', String(e).split('\n')[0]); await shot(page, `p1-confirm-${RES}-error`); }
}
console.log(log.filter(l => /SENT|->/.test(l) && !/ai\/history|saved":true/.test(l)).map(l => l.slice(0, 220)).join('\n'));
await browser.close();
