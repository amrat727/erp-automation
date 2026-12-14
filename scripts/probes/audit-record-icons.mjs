// 15 Dec 2026 (READ-ONLY): click the record's OWN history control and read what opens (dialog count or tab panel)
import { open } from '../lib/probe-lib.mjs';
const steps = [
  ['/agents/761/overview', 'agent-761', p => p.locator('main button:visible[aria-label="History"], main button:visible[title="History"]').first()],
  ['/suppliers/408/overview', 'supplier-408', p => p.locator('main button:visible[aria-label="History"], main button:visible[title="History"]').first()],
  ['/quotes/189', 'quote-189', p => p.locator('main [role=tab]:visible, main button:visible').filter({ hasText: /^\s*History\s*$/ }).first()],
  ['/packages/80', 'package-80', p => p.locator('main button:visible').filter({ hasText: /Audit History/ }).last()],
];
const { browser, page } = await open({});
for (const [u, name, get] of steps) {
  await page.goto(u); await page.waitForTimeout(15000);
  const c = get(page); if (!(await c.count())) { console.log(name, 'control not found'); continue; }
  const box = await c.boundingBox(); await c.click(); 
  await page.waitForFunction(() => !/Loading\.\.\./.test(document.body.innerText), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(4000);
  const dlg = page.locator('[role=dialog]:visible').last();
  const hasDlg = await dlg.count();
  const t = hasDlg ? (await dlg.innerText()).replace(/\s+/g, ' ') : '';
  console.log(name, 'clicked at y', Math.round(box.y), hasDlg ? `DIALOG: ${t.slice(0, 400)}` : 'no dialog (tab panel)');
  await page.screenshot({ path: `reports/Audit-History/shots/p5-${name}.png` });
}
await browser.close();
