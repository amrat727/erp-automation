// Helper (not a test): READ-ONLY - find "Commercial > Pricing rules" (markup screens) and list the rules:
// which product types (hotel / transfer / activity) get which markup, for which agent. Nothing is saved.
//   node scripts/probes/probe-pricing-rules.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
fs.mkdirSync('screenshots/rt27', { recursive: true });
let base = '';
page.on('request', r => { const m = r.url().match(/^(https:\/\/[^/]*pilottest[^/]*)\//); if (m) base = m[1]; });
const apis = new Set();
page.on('response', r => { if (/pilottest/.test(r.url()) && r.request().method() === 'GET' && /pric|markup|commerc|rule/i.test(r.url())) apis.add(r.url().replace(/^.*?pilottest[^/]*/, '')); });

await page.goto('/dashboard'); await page.waitForTimeout(6000);
const menu = (await page.locator('nav, aside').first().innerText().catch(() => '')).split('\n').map(clean).filter(Boolean);
console.log('menu:', JSON.stringify(menu));
// open every collapsed group and look for Commercial / Pricing / Markup
for (const g of ['Commercial', 'Agent', 'Core', 'Accounts', 'System']) await page.getByText(g, { exact: true }).first().click({ timeout: 3000 }).catch(() => {});
await page.waitForTimeout(1500);
const links = await page.locator('a[href]').evaluateAll(as => as.map(a => `${a.innerText.trim()} -> ${a.getAttribute('href')}`).filter(t => /pric|markup|commerc|rule/i.test(t)));
console.log('links:', JSON.stringify(links));
for (const u of ['/commercial/pricing-rules', '/pricing-rules', '/commercial', '/markups', '/agents/markups']) {
  await page.goto(u).catch(() => {}); await page.waitForTimeout(4000);
  const t = clean(await page.locator('main').innerText().catch(() => ''));
  console.log(`\n[${u}] ${page.url()} :: ${t.slice(0, 1500)}`);
  if (/rule|markup/i.test(t) && !/not found|404/i.test(t)) await page.screenshot({ path: `screenshots/rt27/pricing${u.replace(/\W+/g, '-')}.png`, fullPage: true });
}
console.log('\napis seen:', JSON.stringify([...apis]));
console.log('blocked:', JSON.stringify(log));
await browser.close();
