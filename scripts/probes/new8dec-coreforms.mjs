// 8 Dec 2026 (READ-ONLY, NEW company): add-forms + dropdown options of Core > Allotment, Feedback Question, Flex 1, Province, Desk Location, Personnel. Writes blocked by probe-lib.
// Run: SESSION_FILE=playwright/.auth/new-session.json node scripts/probes/new8dec-coreforms.mjs
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const go = async (...path) => {
  await page.goto('/dashboard'); await page.waitForTimeout(6000);
  for (const p of path) { await page.getByText(p, { exact: true }).first().click().catch(() => console.log('   no menu', p)); await page.waitForTimeout(900); }
  await page.waitForTimeout(5000);
};
for (const path of [['Core', 'Product', 'Allotment'], ['Core', 'Application', 'Feedback Question'], ['Core', 'Application', 'Flex', 'Flex 1'], ['Core', 'Region', 'Province'], ['Core', 'Region', 'Desk Location'], ['Core', 'Resource', 'Personnel']]) {
  await go(...path);
  const name = path.at(-1);
  console.log(`== ${name} URL ${page.url()} PAGE:`, clean(await page.locator('main').innerText().catch(() => '')).slice(0, 500));
  const add = page.locator('main').getByRole('button', { name: /^(Add|New|Create)/ }).first();
  if (!(await add.count())) continue;
  await add.click(); await page.waitForTimeout(3000);
  const d = page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last(); const host = (await d.count()) ? d : page.locator('main');
  console.log(`== ${name} FORM:`, clean(await host.innerText()).slice(0, 900));
  for (const c of await host.locator('[role=combobox], input[placeholder^="Select"]').all()) {
    const lab = await c.evaluate(e => e.closest('.MuiFormControl-root, .MuiAutocomplete-root')?.querySelector('label')?.innerText || e.getAttribute('aria-label') || e.placeholder || '');
    await c.click().catch(() => {}); await page.waitForTimeout(900);
    console.log(`   ${name} FIELD`, clean(lab), '->', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)).slice(0, 400));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  await page.screenshot({ path: `screenshots/acct7dec/new-${name.replace(/\W+/g, '-').toLowerCase()}-form.png` });
}
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
