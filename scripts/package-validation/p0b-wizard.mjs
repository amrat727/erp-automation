// READ-ONLY: the Manual "Create a Package" form (every section and option list) and package 90's Overview edit form. Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page, log } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1200 });
const vis = l => l.filter({ visible: true });
const out = {};
const fields = async (root) => root.locator('input, textarea, [role=combobox]').filter({ visible: true }).evaluateAll(e => e.map(x => {
  const lab = x.closest('.MuiFormControl-root, .MuiTextField-root, label')?.querySelector('label')?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '';
  return `${lab.trim()} [${x.type || x.getAttribute('role')}${x.required ? ' *' : ''}]=${x.type === 'checkbox' ? x.checked : (x.value || '')}`; }));
try {
  await page.goto('/packages/new'); await page.waitForTimeout(6000);
  await vis(page.getByText('Manual', { exact: true })).first().click(); await page.waitForTimeout(4000);
  const m = vis(page.locator('main, [role=dialog]')).last();
  out.manualUrl = page.url(); out.manualText = clean(await m.innerText()).slice(0, 4000); out.manualFields = await fields(m);
  await shot(page, 'p0b-manual-form');
  // open every combobox / select to list its options
  out.options = {};
  const combos = vis(m.locator('[role=combobox], input[aria-autocomplete=list]'));
  for (let i = 0; i < await combos.count(); i++) { const c = combos.nth(i); const lab = await c.evaluate(x => x.closest('.MuiFormControl-root')?.querySelector('label')?.innerText || x.placeholder || x.getAttribute('aria-label') || 'combo' + Math.random());
    await c.click().catch(() => {}); await page.waitForTimeout(1500); out.options[lab] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 40); await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
  // step/next buttons
  out.buttons = (await vis(m.getByRole('button')).allInnerTexts()).map(clean).filter(Boolean);
  // try Save empty to see required messages (blocked by allowWrites:false anyway)
  const save = vis(m.getByRole('button', { name: /^(Save|Create|Next|Continue)/ })).last(); if (await save.count()) { out.saveLabel = await save.innerText(); await save.click(); await page.waitForTimeout(2500); out.emptySaveErrors = (await vis(page.locator('.Mui-error, .MuiFormHelperText-root, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean); await shot(page, 'p0b-manual-empty-save'); }
  // package 90 overview edit
  await page.goto('/packages/90'); await page.waitForTimeout(8000);
  for (const sec of ['Basic details', 'Agent booking', 'Images', 'Description']) {
    await vis(page.getByText(sec, { exact: true })).first().click().catch(() => {}); await page.waitForTimeout(2000);
    const t = clean(await vis(page.locator('main')).last().innerText()); const i = t.lastIndexOf(sec); out['ov-' + sec] = t.slice(i, i + 1500); }
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(3000);
  const d = vis(page.locator('[role=dialog], main')).last(); out.editText = clean(await d.innerText()).slice(0, 3000); out.editFields = await fields(d); await shot(page, 'p0b-pkg90-edit');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p0b-error'); }
out.blocked = log;
fs.writeFileSync('scratch/pkg23/p0b.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 14000));
await browser.close();
