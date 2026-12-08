import { open } from '../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
for (const [tab, wait] of [['addresses', 'Correspondence'], ['financials', 'Emirates NBD']]) {
  await page.goto(`/agents/761/${tab}`);
  await page.getByText(wait, { exact: false }).first().waitFor({ timeout: 45000 }).catch(() => console.log('not shown', wait));
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `scratch/agent2-${tab}.png` });
}
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
