// READ-ONLY: Add services step 2 (after "Next") for a hotel, a transfer and a tour. Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = {};
const fields = async (root) => root.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => {
  const lab = x.closest('.MuiFormControl-root, .MuiTextField-root')?.querySelector('label')?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '';
  return `${lab.trim()} [${x.type}]=${x.type === 'checkbox' ? x.checked : (x.value || '')}`; }).filter(s => !/^ \[checkbox\]/.test(s)));
try {
  await page.goto('/packages/new'); await page.waitForTimeout(6000);
  await vis(page.getByText('Manual', { exact: true })).first().click(); await page.waitForTimeout(3000);
  await vis(page.getByPlaceholder('Enter name')).first().fill('Draft look');
  await vis(page.getByPlaceholder('Select cities')).first().click(); await page.waitForTimeout(1200); await vis(page.getByRole('option', { name: 'Dubai', exact: true })).first().click(); await page.keyboard.press('Escape');
  await vis(page.locator('input[type=number]')).nth(3).fill('3');
  for (const [ty, name] of [['Accommodation', 'Courtyard Room'], ['Transfer', 'DXB Airport to Dubai Hotel - Private Sedan'], ['Excursion', 'Dhow Cruise Dinner - Dubai Marina']]) {
    await vis(page.getByRole('button', { name: 'Add Services' })).first().click(); await page.waitForTimeout(3500);
    const d = vis(page.locator('[role=dialog]')).last();
    await d.getByRole('button', { name: ty, exact: true }).click(); await page.waitForTimeout(3000);
    await d.getByText(name, { exact: true }).first().click(); await page.waitForTimeout(800);
    await d.getByRole('button', { name: 'Next' }).click(); await page.waitForTimeout(3500);
    out[ty] = { text: clean(await d.innerText()).slice(0, 3000), fields: await fields(d), buttons: (await vis(d.getByRole('button')).allInnerTexts()).map(clean).filter(Boolean) };
    await shot(page, 'p0d-step2-' + ty);
    // list options of every combobox in step 2
    const cb = vis(d.locator('[role=combobox], input[aria-autocomplete=list]')); out[ty].options = {};
    for (let i = 0; i < await cb.count(); i++) { const c = cb.nth(i); const lab = await c.evaluate(x => x.closest('.MuiFormControl-root')?.querySelector('label')?.innerText || x.placeholder || 'c' + i);
      await c.click().catch(() => {}); await page.waitForTimeout(1200); out[ty].options[lab] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 25); await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
    await d.getByRole('button', { name: /^Cancel|^Back/ }).first().click().catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(1500);
    if (await vis(page.locator('[role=dialog]')).count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p0d-error'); }
fs.writeFileSync('scratch/pkg23/p0d.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 12000));
await browser.close();
