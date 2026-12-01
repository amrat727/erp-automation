// Helper (not a test): READ-ONLY - the markup set for agent 35 "QA Auto B2B Agent" (tabs + API). Nothing is saved.
//   node scripts/probes/probe-agent-markup.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';
const { browser, page } = await open({});
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s\u200b]+/g, ' ').trim();
const bodies = [];
page.on('response', async r => { if (/pilottest/.test(r.url()) && r.request().method() === 'GET' && /markup|pric/i.test(r.url())) bodies.push(r.url().replace(/^.*?pilottest[^/]*/, '') + ' => ' + (await r.text().catch(() => '')).slice(0, 1500)); });
await page.goto('/agents/35/overview'); await page.waitForTimeout(7000);
const tabs = (await page.getByRole('tab').allInnerTexts()).map(clean);
console.log('tabs:', JSON.stringify(tabs));
for (const t of tabs.filter(x => /markup|pric|commerc/i.test(x))) {
  await page.getByRole('tab', { name: t }).last().click(); await page.waitForTimeout(4000);
  console.log(`[${t}]`, clean(await page.locator('main').innerText()).slice(-1800));
  fs.mkdirSync('screenshots/rt27', { recursive: true });
  await page.screenshot({ path: `screenshots/rt27/agent35-${t.toLowerCase().replace(/\W+/g, '-')}.png`, fullPage: true });
}
console.log('markup APIs:', bodies.join('\n'));
await browser.close();
