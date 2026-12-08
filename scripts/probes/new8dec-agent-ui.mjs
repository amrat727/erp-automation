// 8 Dec 2026 (READ-ONLY, NEW company): agent list + every tab of one agent; prints each tab's text and empty-looking tabs, screenshots.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const id = process.argv[2] || '761';
await page.goto('/agents'); await page.waitForTimeout(8000);
console.log('LIST', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 900));
await page.screenshot({ path: 'scratch/agent-list.png' });
await page.goto(`/agents/${id}/overview`); await page.getByRole('tab', { name: 'Addresses' }).first().waitFor({ timeout: 40000 }); await page.waitForTimeout(3000);
const tabs = [...new Set(await page.getByRole('tab').allInnerTexts())].filter(t => t && !t.startsWith('Agent - '));
console.log('TABS', tabs);
for (const t of tabs) {
  await page.getByRole('tab', { name: t, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(4000);
  const txt = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  console.log(`\n## ${t}: ${/no records|no data|nothing|not set|empty/i.test(txt) ? '(has empty markers) ' : ''}${txt.slice(-700)}`);
  await page.screenshot({ path: `scratch/agent-${t.replace(/\W+/g, '_')}.png`, fullPage: true });
}
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
