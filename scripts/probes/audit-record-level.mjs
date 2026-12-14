// 14 Dec 2026 (READ-ONLY): does a RECORD's Audit History show only that record? Compare the dialog count on the record page with the API count for the record.
import { open } from '../lib/probe-lib.mjs';
import { api, items } from './../seed/seed-lib.mjs';
const recs = [['/reservations/688', 'Reservation', 688], ['/agents/761/overview', 'Agent', 761], ['/quotes/189', 'Quote', 189], ['/packages/80', 'Package', 80], ['/suppliers/408/overview', 'Supplier', 408]];
const { browser, page } = await open({});
for (const [u, ent, id] of recs) {
  const a = (await api('GET', `/core/audit?Page=1&PageSize=1&entityName=${ent}&entityId=${id}&includeChildren=true`)).json;
  const all = (await api('GET', `/core/audit?Page=1&PageSize=1&entityName=${ent}&includeChildren=true`)).json;
  await page.goto(u); await page.waitForTimeout(15000); await page.screenshot({ path: `reports/Audit-History/shots/p3-page-${ent}-${id}.png`, fullPage: false });
  const btn = page.locator('button:visible').filter({ hasText: /audit/i }).or(page.locator('button[aria-label*="udit" i]:visible, button[title*="udit" i]:visible'));
  const n = await btn.count(); const seen = [];
  for (let i = 0; i < n; i++) {
    const label = await btn.nth(i).evaluate(b => (b.innerText || b.getAttribute('aria-label') || b.getAttribute('title') || '').trim());
    const where = await btn.nth(i).evaluate(b => b.closest('header, [class*=toolbar], [class*=Header], main')?.tagName + ' y=' + Math.round(b.getBoundingClientRect().y));
    await btn.nth(i).click().catch(() => {}); await page.locator('[role=dialog]:visible').last().getByText(/changes?$|No changes yet/).first().waitFor({ timeout: 120000 }).catch(() => {}); await page.waitForTimeout(2000);
    const dlg = page.locator('[role=dialog]:visible').last(); const t = (await dlg.innerText().catch(() => '')).replace(/\s+/g, ' ');
    seen.push(`[${label} @${where}] "${(t.match(/([\d,]+) changes?/) || [])[1]}" first: ${t.split(/changes?/)[1]?.slice(0, 140)}`);
    await dlg.screenshot({ path: `reports/Audit-History/shots/p3-${ent}-${id}-${i}.png` }).catch(() => {});
    await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  }
  console.log(`${ent} ${id}: API record=${a.totalCount} module=${all.totalCount} | UI on record page: ${seen.join(' || ') || 'no audit button'}`);
}
await browser.close();
