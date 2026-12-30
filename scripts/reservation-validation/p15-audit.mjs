// READ-ONLY: 000894 record Audit History (header clock icon) - full text, scrolled.
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const { browser, page, log, sh, guard, open } = await start({ allowWrites: false, TAG: 'A-audit' });
const out = {};
try {
  await open(); await guard('audit');
  await vis(page.getByRole('button', { name: 'Audit History', exact: true })).last().click(); await page.waitForTimeout(6000);
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
  // expand any "show more"/accordion rows
  for (let i = 0; i < 4; i++) { const nb = vis(d.getByRole('button', { name: 'Newer changes' })); if (!(await nb.count()) || await nb.isDisabled()) break; await nb.click(); await page.waitForTimeout(3000); }
  for (let i = 0; i < 15; i++) { const b = vis(d.getByRole('button', { name: /^Show \d+ more/ })).first(); if (!(await b.count())) break; await b.click().catch(() => {}); await page.waitForTimeout(500); }
  out.audit = clean(await d.innerText()); out.btns = await vis(d.locator('button')).evaluateAll(e => e.map(b => b.innerText.trim() || b.getAttribute('aria-label')).filter(Boolean));
  await sh('history');
} catch (e) { out.error = String(e).split('\n')[0]; await sh('error'); }
out.log = log; fs.writeFileSync('scratch/res29/p15-audit.json', JSON.stringify(out, null, 1)); console.log(out.audit?.slice(0, 12000) || JSON.stringify(out));
await browser.close();
