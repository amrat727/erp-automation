// 14 Dec 2026 (READ-ONLY): supplier 548 Audit History after long-text edits - screenshots + layout + time shown vs API (UTC)
import { open } from '../lib/probe-lib.mjs';
const OUT = 'reports/Audit-History/shots'; const log = []; const { browser, page } = await open({ log });
for (const tab of ['contacts', 'overview']) {
  const t0 = Date.now(); await page.goto(`/suppliers/548/${tab}`);
  await page.getByText(/Arabian Oryx/).first().waitFor({ timeout: 180000 }).catch(() => {});
  console.log(tab, 'page ready in', ((Date.now() - t0) / 1000).toFixed(0) + 's', 'text:', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 200));
  await page.screenshot({ path: `${OUT}/sup548-${tab}-page.png` });
  const btn = page.locator('button:visible').filter({ hasText: /audit/i }).or(page.locator('button[aria-label*="udit" i]:visible, button[title*="udit" i]:visible')).first();
  if (!(await btn.count())) { console.log(tab, 'NO audit button'); continue; }
  await btn.click(); await page.waitForTimeout(8000);
  const dlg = page.locator('[role=dialog]:visible').last();
  const txt = await dlg.innerText(); console.log(tab, 'AUDIT', txt.replace(/\n+/g, ' | ').slice(0, 2500));
  await dlg.screenshot({ path: `${OUT}/sup548-${tab}-audit.png` });
  // overflow check
  const bad = await dlg.evaluate(d => [...d.querySelectorAll('*')].filter(e => !e.children.length && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 2 || e.getBoundingClientRect().right > d.getBoundingClientRect().right + 2)).map(e => e.textContent.trim().slice(0, 80) + ` (${e.scrollWidth}>${e.clientWidth})`));
  console.log(tab, 'OVERFLOW', JSON.stringify(bad.slice(0, 10)), 'hScroll', await dlg.evaluate(d => d.scrollWidth > d.clientWidth));
  // scroll inside to the long entries
  const long = dlg.getByText(/Al Abraj Street|Coach Allocation/).first();
  if (await long.count()) { await long.scrollIntoViewIfNeeded(); await page.waitForTimeout(1000); await dlg.screenshot({ path: `${OUT}/sup548-${tab}-audit-long.png` }); console.log(tab, 'long entry found'); } else console.log(tab, 'long entry NOT in first page');
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
}
await browser.close();
