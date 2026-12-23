// READ-ONLY: Agent list (headers, filters, rows), Add Agent form (every section, options), agent 761 detail (every tab). Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = {};
const fields = async root => root.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => {
  const lab = x.closest('.MuiFormControl-root, .MuiTextField-root')?.querySelector('label')?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '';
  return `${lab.trim()} [${x.type}${x.required ? ' *' : ''}]=${x.type === 'checkbox' ? x.checked : (x.value || '')}`; }).filter(s => !/^(Inactive|Active)? ?\[checkbox\]=(true|false)$/.test(s)));
const mainT = async () => clean(await vis(page.locator('main')).last().innerText());
try {
  await page.goto('/agents'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  out.headers = (await vis(page.locator('main thead th')).allInnerTexts()).map(clean);
  out.rows = (await vis(page.locator('main tbody tr')).allInnerTexts()).slice(0, 8).map(t => t.replace(/\s+/g, ' '));
  out.listButtons = (await vis(page.locator('main').last().getByRole('button')).allInnerTexts()).map(clean).filter(Boolean).slice(0, 30);
  out.listTop = (await mainT()).slice(0, 700); await shot(page, 'p0-list');
  await vis(page.getByRole('button', { name: /^Add Agent/ })).first().click(); await page.waitForTimeout(5000);
  const f = vis(page.locator('[role=dialog], main')).last();
  out.addText = (await mainT()).split('Add Agent').pop().slice(0, 4000); out.addFields = await fields(f); await shot(page, 'p0-add');
  out.addOptions = {};
  const combos = vis(f.locator('[role=combobox], input[aria-autocomplete=list]'));
  for (let i = 0; i < Math.min(await combos.count(), 25); i++) { const c = combos.nth(i); const lab = await c.evaluate(x => x.closest('.MuiFormControl-root')?.querySelector('label')?.innerText || x.placeholder || 'c');
    if (/^(10|5|25)$/.test(await c.inputValue().catch(() => ''))) continue;
    await c.click().catch(() => {}); await page.waitForTimeout(1300); out.addOptions[lab + '#' + i] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 30); await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  const save = vis(f.getByRole('button', { name: /^(Save|Create)/ })).last(); out.saveLabel = await save.innerText(); await save.click(); await page.waitForTimeout(2500);
  out.emptySaveErrors = (await vis(page.locator('.Mui-error, .MuiFormHelperText-root, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean); await shot(page, 'p0-add-empty-save');
  await page.goto('/agents/761'); await page.waitForTimeout(9000);
  out.detailTabs = (await vis(page.getByRole('tab')).allInnerTexts()).map(clean); out.detailTop = (await mainT()).slice(0, 2500); await shot(page, 'p0-761');
  for (const t of out.detailTabs) { const tb = vis(page.getByRole('tab', { name: t, exact: true })).first(); if (!(await tb.count()) || await tb.isDisabled()) continue; await tb.click(); await page.waitForTimeout(3500);
    const txt = await mainT(); const i = txt.lastIndexOf(t.split('\n')[0]); out['tab ' + t] = txt.slice(i, i + 2500); await shot(page, 'p0-761-' + t.replace(/\W+/g, '_')); }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p0-error'); }
fs.writeFileSync('scratch/agt23/p0.json', JSON.stringify(out, null, 1)); console.log(Object.keys(out).join(', '), out.error || '');
await browser.close();
