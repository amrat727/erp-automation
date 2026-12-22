import { session, pick, typeDate, shot, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
try {
  await page.goto('/recurringjournals'); await page.waitForTimeout(8000);
  await page.getByRole('button', { name: 'Add Recurring Journal' }).click(); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]').last();
  await d.getByPlaceholder('Enter name').fill('Office rent - Al Fahidi office (monthly)');
  await d.getByPlaceholder('Enter narration').fill('Office rent - Al Fahidi office, Bur Dubai');
  await d.getByPlaceholder('Enter reference').fill('RENT-ALFAHIDI');
  await d.getByPlaceholder('Select processing').click(); await page.getByRole('option', { name: /Manual/ }).click();
  await typeDate(page, d.getByPlaceholder('DD MMM YYYY').first(), '01 Jan 2027');
  const sw = d.getByRole('switch').first(); if (await sw.isChecked()) await sw.click(); console.log('active now', await sw.isChecked());
  const combos = d.getByPlaceholder('Account');
  await pick(page, combos.nth(0), '6200', /^6200/); await pick(page, combos.nth(1), '1110', /^1110/);
  const nums = d.locator('input[type=number]'); await nums.nth(0).fill('12500'); await nums.nth(3).fill('12500');
  await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E14-recurring-form.png' });
  const rp = page.waitForResponse(r => /recurring-journals/.test(r.url()) && ['POST', 'PUT'].includes(r.request().method()));
  await d.getByRole('button', { name: 'Save' }).click(); const r = await rp; const t = await r.text(); console.log('RECURRING', r.status(), t.slice(0, 600));
  await page.waitForTimeout(5000); await shot(page, 'p1-E14-recurring-after');
  console.log((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 700));
  if (r.status() < 300) addToBook({ event: 'E14', type: 'Recurring template (inactive, posts nothing)', number: JSON.parse(t).id, date: '2027-01-01', narration: 'Office rent - Al Fahidi office (monthly), Manual, inactive', lines: [] });
} catch (e) { console.log('ERR', e.message.slice(0, 300)); await shot(page, 'p1-E14-error'); }
await browser.close();
