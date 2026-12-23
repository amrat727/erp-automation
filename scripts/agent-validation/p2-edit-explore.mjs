// READ-ONLY: agent ID's tabs - values shown, then each tab's Edit form (fields, options, buttons) and Cancel. Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832;
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = {};
const fields = async root => root.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => {
  const lab = x.closest('.MuiFormControl-root, .MuiTextField-root')?.querySelector('label')?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '';
  return `${lab.trim().replace(/\s+/g, ' ')} [${x.type}]=${x.type === 'checkbox' ? x.checked : (x.value || '')}`; }));
const panel = () => vis(page.locator('main')).last();
try {
  for (const tab of ['Overview', 'Contacts', 'Financials', 'Access']) {
    await page.goto(`/agents/${ID}/${tab.toLowerCase()}`); await page.waitForTimeout(9000);
    const t = clean(await panel().innerText()); const i = t.indexOf('On-behalf activity\nEdit'); out[tab + ' view'] = t.slice(i >= 0 ? i + 19 : 0, (i >= 0 ? i : 0) + 2600);
    await shot(page, `p2-${ID}-${tab}`);
    const ed = vis(page.getByRole('button', { name: 'Edit', exact: true })).first(); if (!(await ed.count())) continue;
    await ed.click(); await page.waitForTimeout(3500);
    const d = vis(page.locator('[role=dialog]')).last(); const root = (await d.count()) ? d : panel();
    out[tab + ' edit'] = clean(await root.innerText()).slice(0, 3500); out[tab + ' fields'] = (await fields(root)).filter(s => !/^(Inactive|Active)? ?\[checkbox\]/.test(s) || /\]=true|\]=false/.test(s)).slice(0, 80);
    out[tab + ' buttons'] = [...new Set((await vis(root.getByRole('button')).allInnerTexts()).map(clean).filter(Boolean))].slice(0, 60);
    await shot(page, `p2-${ID}-${tab}-edit`);
    const c = vis(root.getByRole('button', { name: /^Cancel$/ })).last(); if (await c.count()) await c.click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p2-error'); }
fs.writeFileSync(`scratch/agt23/p2-${ID}.json`, JSON.stringify(out, null, 1)); console.log(Object.keys(out).join(', '), out.error || '');
await browser.close();
