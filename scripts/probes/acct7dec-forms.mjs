// 7 Dec 2026 (READ-ONLY): Account Group, Chart of Accounts, Tax, Tax Detail "add" forms - field names and dropdown options (classification, group class); existing rows. Nothing saved (probe-lib blocks writes).
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
for (const [nav, path] of [['Account Group', '/accountgroup'], ['Chart of Accounts', '/chartofaccounts'], ['Tax', '/tax'], ['Tax Detail', '/taxdetail']]) {
  await page.goto('/'); await page.waitForTimeout(6000);
  await page.getByText('Accounts', { exact: true }).first().click(); await page.waitForTimeout(600);
  await page.getByText('Configuration', { exact: true }).first().click(); await page.waitForTimeout(600);
  await page.getByText(nav, { exact: true }).first().click(); await page.waitForTimeout(7000);
  console.log(`== ${nav} URL ${page.url()} PAGE:`, clean(await page.locator('main').innerText()).slice(0, 700));
  const add = page.locator('main').getByRole('button', { name: /^(Add|New|Create)/ }).first();
  if (!(await add.count())) continue;
  await add.click(); await page.waitForTimeout(3000);
  const d = page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last(); const host = (await d.count()) ? d : page.locator('main');
  console.log(`== ${nav} FORM:`, clean(await host.innerText()).slice(0, 900));
  for (const c of await host.locator('[role=combobox], input[readonly], input[placeholder^="Select"], input[placeholder^="Search"]').all()) {
    const lab = await c.evaluate(e => e.closest('.MuiFormControl-root, .MuiAutocomplete-root')?.querySelector('label')?.innerText || e.getAttribute('aria-label') || e.placeholder || '');
    await c.click().catch(() => {}); await page.waitForTimeout(900);
    console.log(`   ${nav} FIELD`, clean(lab), '->', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)).slice(0, 500));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  await page.screenshot({ path: `screenshots/acct7dec/${path.slice(1)}-form.png` });
  await host.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => page.keyboard.press('Escape'));
}
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
