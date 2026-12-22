// WRITE (own agent 807): Adjust CN-2026-00014 against refund journal JV-2026-00322
import { session, shot, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
try {
  await page.goto('/receivables'); await page.waitForTimeout(9000);
  await page.locator('main input').first().click(); await page.waitForTimeout(1500);
  await page.getByRole('option', { name: 'Arabian Gulf Holidays LLC' }).first().click(); await page.waitForTimeout(8000);
  await page.locator('main tr').filter({ hasText: 'CN-2026-00014' }).getByRole('button', { name: 'Adjust', exact: true }).click(); await page.waitForTimeout(4000);
  const d = page.locator('[role=dialog]:visible').last();
  console.log('DIALOG', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 800));
  const tr = d.locator('tr').filter({ hasText: 'JV-2026-00322' }); const cb = tr.locator('input[type=checkbox]');
  if (await cb.count() && !(await cb.isChecked())) await cb.click();
  await tr.locator('input[type=number]').fill('420');
  await d.getByPlaceholder('Enter note').fill('Credit note refunded to agent by TT ENBD-OUT-55830');
  await page.waitForTimeout(800); await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E13d-adjust.png' });
  const rp = page.waitForResponse(r => /\/accounts\//.test(r.url()) && ['POST', 'PUT'].includes(r.request().method()) && !/ai\//.test(r.url()), { timeout: 90000 });
  await d.getByRole('button', { name: /^Adjust [A-Z]{3}/ }).click(); const r = await rp; console.log('POST', r.status(), r.url().replace(/^.*\/accounts/, ''), (await r.text()).slice(0, 400));
  await page.waitForTimeout(7000); await shot(page, 'p1-E13d-adjust-after');
  console.log('AFTER', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 700));
  if (r.status() < 300) addToBook({ event: 'E13d', type: 'Allocation (no journal)', number: 'CN-2026-00014 vs JV-2026-00322', lines: [] });
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, 'p1-E13d-error'); }
console.log(log.filter(l => /SENT/.test(l) && !/ai\//.test(l)).map(l => l.slice(0, 400)).join('\n'));
await browser.close();
