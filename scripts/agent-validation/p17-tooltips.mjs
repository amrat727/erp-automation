// READ-ONLY: every (i) tooltip on Agents list, Add Agent, and agent ID tabs (view + edit) - hover each, read the text; also labels with no (i).
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832;
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = {};
const sweep = async (key, root) => {
  const icons = vis(root.locator('.col-info, [data-testid=InfoOutlinedIcon], svg[data-testid*="Info"]'));
  const n = await icons.count(); const res = [];
  for (let i = 0; i < n; i++) { const ic = icons.nth(i); const near = await ic.evaluate(e => { let p = e.parentElement; for (let k = 0; k < 3 && p && !p.innerText.trim(); k++) p = p.parentElement; return (p?.innerText || '').trim().split('\n')[0].slice(0, 50); });
    let txt = await ic.getAttribute('aria-label'); if (!txt) { await ic.hover().catch(() => {}); await page.waitForTimeout(700); txt = (await vis(page.locator('[role=tooltip]')).allInnerTexts().catch(() => [])).join(' '); }
    res.push(`${near} => ${clean(txt || '(empty)').replace(/\n/g, ' ')}`); }
  out[key] = res;
  out[key + ' labels'] = await root.locator('label').filter({ visible: true }).evaluateAll(e => e.map(x => x.innerText.replace(/\*/g, '').trim()).filter(Boolean));
};
try {
  await page.goto('/agents'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2000);
  await sweep('list', main());
  await vis(page.getByRole('button', { name: /^Add Agent/ })).first().click(); await page.waitForTimeout(4000);
  await sweep('add', vis(page.locator('[role=dialog], main')).last()); await shot(page, 'p17-add');
  for (const tab of ['overview', 'contacts', 'financials', 'access']) {
    await page.goto(`/agents/${ID}/${tab}`); await page.waitForTimeout(8000); await sweep(tab + ' view', main());
    await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(2500); await sweep(tab + ' edit', main());
  }
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'p17-error'); }
fs.writeFileSync('scratch/agt23/p17.json', JSON.stringify(out, null, 1)); console.log(Object.entries(out).map(([k, v]) => k + ': ' + (Array.isArray(v) ? v.length : v)).join('\n'));
await browser.close();
