// Helper (READ-ONLY): B2B search pages for Packages and Self drive - which layout (List / Grid) they open in and whether the agent may switch it (compare with Portal CMS > Listing Layout / Package Options).
import { chromium } from '@playwright/test';
const b = await chromium.launch(); const ctx = await b.newContext({ baseURL: 'https://b2b.nexgenpilot.com', storageState: '../b2b-automation/playwright/.auth/b2b.json', viewport: { width: 1500, height: 950 } }); const p = await ctx.newPage();
await p.goto('/search/hotel'); await p.getByRole('button', { name: 'Skip' }).click({ timeout: 15000 }).catch(() => {});
for (const tab of ['Packages', 'Self Drive', 'Bundles']) {
  const t = p.getByRole('link', { name: tab, exact: true }).or(p.getByRole('tab', { name: tab, exact: true })).or(p.getByRole('button', { name: tab, exact: true })).first();
  if (!(await t.count())) { console.log(tab, '-> no tab'); continue; }
  await t.click(); await p.waitForTimeout(6000);
  console.log(`\n== ${tab} == url ${p.url()}`);
  console.log('TEXT', (await p.locator('main').first().innerText().catch(() => p.locator('body').innerText())).replace(/\s+/g, ' ').slice(0, 900));
  console.log('LAYOUT CONTROLS', JSON.stringify(await p.locator('[aria-label*="list" i],[aria-label*="grid" i],button:has-text("Grid"),button:has-text("List")').evaluateAll(es => es.map(e => [e.getAttribute('aria-label'), e.innerText.slice(0, 20), e.getAttribute('aria-pressed')]))));
}
console.log('\nall nav links', JSON.stringify(await p.locator('a[href^="/search"]').evaluateAll(es => [...new Set(es.map(e => e.getAttribute('href') + ':' + e.innerText.trim().slice(0, 15)))])));
await b.close();
