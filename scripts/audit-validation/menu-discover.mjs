// READ-ONLY: open every ERP side-menu group, click every menu item, record its name and URL -> reports/Audit-History/menu-23dec.json
import fs from 'fs';
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
await page.goto('/dashboard'); await page.waitForTimeout(9000);
const nav = page.locator('nav, aside, .MuiDrawer-paper').filter({ hasText: 'Operations' }).first();
const items = async () => nav.locator('[role=button], a, li > div').filter({ visible: true }).evaluateAll(e => e.map(x => x.innerText.trim().split('\n')[0]).filter(Boolean));
const out = []; const seen = new Set();
const groups = ['Core', 'Finance', 'System', 'Content Studio', 'Operations'];
let names = [...new Set(await items())];
for (const g of groups) { const b = nav.getByText(g, { exact: true }).first(); await b.click().catch(() => {}); await page.waitForTimeout(800); }
names = [...new Set(await items())]; console.log('items', names.length);
for (const n of names) {
  if (seen.has(n)) continue; seen.add(n);
  const el = nav.getByText(n, { exact: true }).first(); if (!(await el.count())) continue;
  const before = page.url(); await el.click().catch(() => {}); await page.waitForTimeout(2500);
  const url = new URL(page.url()).pathname;
  if (page.url() !== before) out.push({ name: n, url });
  else { const sub = [...new Set(await items())].filter(x => !names.includes(x)); if (sub.length) { names.push(...sub); out.push({ name: n, group: true, children: sub }); } }
}
fs.writeFileSync('reports/Audit-History/menu-23dec.json', JSON.stringify(out, null, 1)); console.log(out.filter(x => !x.group).length, 'pages'); console.log(out.map(x => x.name + ' ' + (x.url || '[group: ' + x.children.join(', ') + ']')).join('\n'));
await browser.close();
