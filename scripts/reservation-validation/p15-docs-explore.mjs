// READ-ONLY: 000894 header Documents dialog - list every control and its options. Nothing rendered.
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const { browser, page, log, sh, main, guard, open, btns, inputs } = await start({ allowWrites: false, TAG: 'A-docsx' });
const out = {};
try {
  await open(); await guard('docs');
  await vis(page.getByRole('button', { name: /^Documents/ })).last().click(); await page.waitForTimeout(3500);
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
  out.dialog = clean(await d.innerText()).slice(0, 3000); out.inputs = await inputs(d); out.btns = await btns(d); await sh('dialog');
  const combos = vis(d.locator('[role=combobox]')); out.comboCount = await combos.count(); out.combos = [];
  for (let i = 0; i < out.comboCount; i++) { await combos.nth(i).click(); await page.waitForTimeout(1500);
    out.combos.push({ i, value: await combos.nth(i).evaluate(x => x.value ?? x.innerText), options: (await vis(page.getByRole('option')).allInnerTexts()).map(clean) });
    await sh('combo' + i); await page.keyboard.press('Escape'); await page.waitForTimeout(600); }
  out.checkboxes = await vis(d.locator('input[type=checkbox], input[type=radio]')).evaluateAll(e => e.map(x => { const l = x.closest('label')?.innerText || x.parentElement?.parentElement?.innerText || ''; return l.replace(/\s+/g, ' ').slice(0, 80) + (x.checked ? ' [x]' : ' [ ]'); }));
} catch (e) { out.error = String(e).split('\n')[0]; await sh('error'); }
out.log = log; fs.writeFileSync('scratch/res29/p15-docs-explore.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 12000));
await browser.close();
