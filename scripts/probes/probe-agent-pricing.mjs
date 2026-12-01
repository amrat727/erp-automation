// Helper (not a test): READ-ONLY - find the "Agent Pricing" screen (formerly "Pricing Rules") and read its rules:
// which product types (Hotel / Transfer / Activity) get which markup. Nothing is saved.
//   node scripts/probes/probe-agent-pricing.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s\u200b]+/g, ' ').trim();
fs.mkdirSync('screenshots/rt27', { recursive: true });
const apis = [];
page.on('response', async r => { if (/pilottest/.test(r.url()) && r.request().method() === 'GET' && /pric|markup/i.test(r.url())) apis.push(r.url().replace(/^.*?pilottest[^/]*/, '') + ' => ' + (await r.text().catch(() => '')).slice(0, 2500)); });
await page.goto('/dashboard'); await page.waitForTimeout(5000);
// expand every menu group, then list the links
for (const g of await page.locator('nav [aria-expanded=false], aside [aria-expanded=false]').all()) await g.click().catch(() => {});
await page.waitForTimeout(1500);
const links = await page.locator('a[href]').evaluateAll(as => as.map(a => `${a.innerText.trim()} -> ${a.getAttribute('href')}`));
console.log('pricing links:', JSON.stringify(links.filter(t => /pric|markup|commerc/i.test(t))));
for (const u of ['/agent-pricing', '/agents/pricing', '/agentpricing', '/pricing', '/pricing-rules', '/agent/pricing']) {
  await page.goto(u); await page.waitForTimeout(4000);
  const t = clean(await page.locator('main').innerText());
  if (/not found/i.test(t)) { console.log(`[${u}] not found`); continue; }
  console.log(`\n[${u}] ${page.url()} :: ${t.slice(0, 2000)}`);
  await page.screenshot({ path: 'screenshots/rt27/agent-pricing.png', fullPage: true });
  break;
}
console.log('\napis:', apis.join('\n').slice(0, 4000));
await browser.close();
