// READ-ONLY: On-behalf activity tab of agents (both directions). Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1600, height: 1300 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = {};
try {
  for (const id of (process.env.IDS || '832,761').split(',')) {
    await page.goto(`/agents/${id}/on-behalf-activity`); await page.waitForTimeout(9000);
    if (!/on-behalf/.test(page.url())) { await vis(page.getByRole('tab', { name: /On-behalf/ })).first().click(); await page.waitForTimeout(4000); }
    for (const v of ['Done for This Agent', 'Done by This Agent']) { const b = vis(main().getByText(v, { exact: true })).first(); if (await b.count()) { await b.click(); await page.waitForTimeout(3500); }
      const t = clean(await main().innerText()); const i = t.indexOf('When'); out[id + ' ' + v] = t.slice(i, i + 1500); await shot(page, `p14-${id}-${v.split(' ')[1]}`); }
  }
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'p14-error'); }
fs.writeFileSync('scratch/agt23/p14.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 6000));
await browser.close();
