// READ-ONLY: Manual package > Add Services dialog: service types, search, fields per type; Add Rule (cancellation) row. Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = {};
const fields = async (root) => root.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => {
  const lab = x.closest('.MuiFormControl-root, .MuiTextField-root')?.querySelector('label')?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '';
  return `${lab.trim()} [${x.type}]=${x.type === 'checkbox' ? x.checked : (x.value || '')}`; }));
try {
  await page.goto('/packages/new'); await page.waitForTimeout(6000);
  await vis(page.getByText('Manual', { exact: true })).first().click(); await page.waitForTimeout(3000);
  await vis(page.getByPlaceholder('Enter name')).first().fill('Draft look');
  await vis(page.getByPlaceholder('Select cities')).first().click(); await page.waitForTimeout(1200); await vis(page.getByRole('option', { name: 'Dubai', exact: true })).first().click(); await page.keyboard.press('Escape');
  const nights = vis(page.locator('input[type=number]')).nth(3); await nights.fill('3');
  await vis(page.getByRole('button', { name: 'Add Rule' })).first().click(); await page.waitForTimeout(1500);
  const t0 = clean(await vis(page.locator('main, [role=dialog]')).last().innerText()); const r = t0.indexOf('Cancellation policy'); out.cancelRule = t0.slice(r, r + 600);
  await vis(page.getByRole('button', { name: 'Add Services' })).first().click(); await page.waitForTimeout(4000);
  const d = vis(page.locator('[role=dialog]')).last();
  out.dialog = clean(await d.innerText()).slice(0, 3000); out.dialogFields = await fields(d); out.dialogButtons = (await vis(d.getByRole('button')).allInnerTexts()).map(clean).filter(Boolean);
  await shot(page, 'p0c-add-services');
  for (const ty of ['Accommodation', 'Hotel', 'Transfer', 'Excursion', 'Activity', 'Flight', 'Others', 'Visa', 'Meal']) {
    const b = vis(d.getByRole('button', { name: ty, exact: true }).or(d.getByRole('tab', { name: ty, exact: true }))).first();
    if (!(await b.count())) continue; await b.click(); await page.waitForTimeout(3500);
    out['type-' + ty] = { text: clean(await d.innerText()).slice(0, 2500), fields: await fields(d) }; await shot(page, 'p0c-type-' + ty); }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p0c-error'); }
fs.writeFileSync('scratch/pkg23/p0c.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 15000));
await browser.close();
