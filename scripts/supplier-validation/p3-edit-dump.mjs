// READ-ONLY (saves blocked): open a supplier tab in Edit mode and list every control (label, type, maxlength, value). TAB=overview|contacts|setup|financials|content
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 602, TAB = process.env.TAB || 'overview';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1300 });
await page.goto(`/suppliers/${ID}/${TAB}`); await page.waitForTimeout(10000);
const ed = page.getByRole('button', { name: 'Edit', exact: true }).filter({ visible: true }).last(); if (await ed.count()) { await ed.click(); await page.waitForTimeout(4000); }
const ctl = await page.evaluate(() => { const out = []; const root = [...document.querySelectorAll('main')].pop();
  for (const el of root.querySelectorAll('input, textarea, [role=checkbox], [role=switch], [role=combobox], button')) {
    const r = el.getBoundingClientRect(); if (!r.width || r.x < 640) continue;
    const lab = el.closest('.MuiFormControl-root, .MuiTextField-root')?.querySelector('label')?.innerText || el.getAttribute('aria-label') || el.placeholder || (el.tagName === 'BUTTON' ? 'BTN ' + el.innerText : '');
    out.push(`${lab.replace(/\s+/g, ' ').trim()} [${el.tagName.toLowerCase()} ${el.type || ''} ${el.getAttribute('role') || ''}${el.maxLength > 0 ? ' max' + el.maxLength : ''}${el.required ? ' req' : ''}] = ${(el.value ?? el.getAttribute('aria-checked') ?? '').toString().slice(0, 60)} @${Math.round(r.x)},${Math.round(r.y)}`); }
  return out; });
const txt = clean(await page.locator('main').last().innerText()); const i = txt.indexOf('Financials\nContent');
fs.writeFileSync(`scratch/sup23/edit-${TAB}.json`, JSON.stringify({ ctl, text: txt.slice(i + 19, i + 6000) }, null, 1));
await shot(page, `p3-edit-${TAB}`); console.log(ctl.join('\n'));
await browser.close();
