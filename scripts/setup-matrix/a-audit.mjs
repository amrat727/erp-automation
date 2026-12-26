// READ ONLY: supplier 603 > Configuration > history (clock) icon: does the audit history show the extras changes made 27 Dec?
import { session, shot, clean } from './lib.mjs'; const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1100 });
const vis = l => l.filter({ visible: true }); const out = {};
try { await page.goto('/suppliers/603/overview'); await page.waitForTimeout(9000); await vis(page.getByRole('tab', { name: 'Configuration' })).last().click(); await page.waitForTimeout(5000);
  const m = vis(page.locator('main')).last(); const edit = vis(m.getByRole('button', { name: 'Edit', exact: true })).last(); const bb = await edit.boundingBox();
  const btns = vis(m.locator('button')); const n = await btns.count(); let best = null;
  for (let i = 0; i < n; i++) { const b = await btns.nth(i).boundingBox(); if (b && Math.abs(b.y - bb.y) < 10 && b.x < bb.x && b.x > bb.x - 60) best = btns.nth(i); }
  out.label = best ? await best.getAttribute('aria-label') : 'none'; if (best) await best.click(); await page.waitForTimeout(5000);
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last(); out.text = clean(await d.innerText()).slice(0, 3000); await shot(page, 'A-audit-extras', false);
} catch (e) { out.error = String(e).slice(0, 300); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
