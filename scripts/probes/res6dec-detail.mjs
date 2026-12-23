// 6 Dec 2026 (READ-ONLY): capture Reservation 000003 detail tabs/dialogs and the Add Reservation form (new build). Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(20000);
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const out = {};
const dump = async (key) => {
  out[key] = {
    url: page.url(),
    tabs: (await page.getByRole('tab').allInnerTexts()).map(clean),
    buttons: [...new Set((await page.locator('button:visible').allInnerTexts()).map(clean).filter(Boolean))],
    tables: await page.locator('main table:visible').evaluateAll(ts => ts.map(t => ({ head: [...t.querySelectorAll('thead th')].map(th => th.innerText.trim()), rows: [...t.querySelectorAll('tbody tr')].slice(0, 8).map(r => [...r.querySelectorAll('td')].map(td => td.innerText.replace(/\s+/g, ' ').trim())) }))),
    text: clean(await page.locator('body').innerText()).slice(0, 5000),
  };
  await page.screenshot({ path: `screenshots/res6dec/${key}.png`, fullPage: true });
};
await page.goto('/reservations/3');
await page.waitForTimeout(9000);
await dump('detail-landing');
const tabs = (await page.getByRole('tab').allInnerTexts()).map(clean);
for (let i = 0; i < tabs.length; i++) {
  await page.getByRole('tab').nth(i).click().catch(() => {});
  await page.waitForTimeout(3500);
  await dump('tab-' + i + '-' + tabs[i].replace(/[^A-Za-z0-9]+/g, '_'));
}
for (const name of ['Documents', 'Data retention', 'Data Retention']) {
  const b = page.getByRole('button', { name, exact: true }).locator('visible=true').first();
  if (await b.count()) { await page.getByRole('tab').first().click().catch(() => {}); await b.click(); await page.waitForTimeout(2500); out['dlg-' + name] = clean(await page.locator('.MuiDialog-paper:visible, [role=dialog]:visible').last().innerText().catch(() => 'none')); out['dlg-' + name + '-buttons'] = (await page.locator('[role=dialog]:visible button').allInnerTexts()).map(clean).filter(Boolean); await page.screenshot({ path: `screenshots/res6dec/dlg-${name.replace(' ', '_')}.png` }); await page.keyboard.press('Escape'); await page.waitForTimeout(1000); }
}
await page.goto('/reservations/new'); await page.waitForTimeout(9000);
await dump('new-form');
out.newLabels = await page.locator('main label:visible, main [role=radio]:visible, main input:visible').evaluateAll(es => es.map(e => `${e.tagName}|${(e.innerText || '').trim()}|${e.getAttribute('placeholder') || ''}|${e.getAttribute('aria-label') || ''}|${e.getAttribute('role') || ''}|${e.type || ''}`));
out.blocked = log;
fs.writeFileSync('reports/Probes/res6dec-probe.json', JSON.stringify(out, null, 1));
await browser.close();
console.log('done; blocked writes:', JSON.stringify(log));
