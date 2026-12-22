import { session, pick, typeDate, shot } from './post-lib.mjs';
import fs from 'fs';
const { browser, page, log } = await session();
try {
  await page.goto('/recurringjournals'); await page.waitForTimeout(8000);
  await page.getByRole('button', { name: 'Add Recurring Journal' }).click(); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]').last();
  const ins = await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '/' + (e.getAttribute('role') || '') + '=' + e.value));
  console.log('INPUTS', ins.join(' ; '));
  const byPh = ph => d.locator(`input[placeholder="${ph}"]`).first();
  await d.locator('input[aria-label=Name], input[placeholder*="ame"]').first().fill('Office rent - Al Fahidi office (monthly)');
  await d.locator('input[aria-label=Narration], input[placeholder*=arration]').first().fill('Office rent - Al Fahidi office, Bur Dubai');
  await d.locator('input[aria-label=Reference], input[placeholder*=eference]').first().fill('RENT-ALFAHIDI');
  // Frequency / Processing comboboxes: print options, choose Monthly / Manual-like
  const combos = d.getByRole('combobox'); const n = await combos.count(); console.log('combos', n);
  for (let i = 0; i < 2; i++) { await combos.nth(i).click(); await page.waitForTimeout(1200); const opts = await page.getByRole('option').allInnerTexts(); console.log('COMBO', i, opts.join(' | ')); 
    const want = i === 0 ? /Monthly/i : /(Review|Manual|Draft|Approval)/i; const o = page.getByRole('option').filter({ hasText: want }).first();
    if (await o.count()) await o.click(); else await page.getByRole('option').first().click(); await page.waitForTimeout(600); }
  fs.writeFileSync('scratch/acct22/recurring-form.txt', (await d.innerText()));
  await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E14-recurring-form-1.png' });
  console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 900));
} catch (e) { console.log('ERR', e.message.slice(0, 300)); }
await browser.close();
