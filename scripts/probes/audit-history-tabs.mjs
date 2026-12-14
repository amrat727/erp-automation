// 14-15 Dec 2026 (READ-ONLY): record-level history = the "History" tab / header icon inside the record (not the list toolbar kept in the background)
import { open } from '../lib/probe-lib.mjs';
import { api } from './../seed/seed-lib.mjs';
const recs = [['/quotes/189', 'Quote', 189], ['/agents/761/overview', 'Agent', 761], ['/packages/80', 'Package', 80], ['/suppliers/408/overview', 'Supplier', 408], ['/reservations/688', 'Reservation', 688]];
const { browser, page } = await open({});
for (const [u, ent, id] of recs) {
  const a = (await api('GET', `/core/audit?Page=1&PageSize=1&entityName=${ent}&entityId=${id}&includeChildren=true`)).json;
  await page.goto(u); await page.waitForTimeout(15000);
  const vis = page.locator('main [role=tab]:visible, main button:visible, main a:visible').filter({ hasText: /^\s*(History|Audit|Activity|Changes|Timeline)/i });
  const labels = await vis.evaluateAll(x => x.map(e => e.innerText.trim() + ' @y=' + Math.round(e.getBoundingClientRect().y)).filter(s => !/y=-|y=0$/.test(s)));
  const icons = await page.locator('main button:visible[aria-label], main button:visible[title]').evaluateAll(x => x.map(e => (e.getAttribute('aria-label') || e.getAttribute('title')) + ' @y=' + Math.round(e.getBoundingClientRect().y)).filter(s => /udit|istory/i.test(s)));
  let out = '';
  const tab = page.locator('main [role=tab]:visible, main button:visible').filter({ hasText: /^\s*History\s*$/ }).first();
  if (await tab.count()) {
    await tab.click(); await page.waitForTimeout(25000);
    const panel = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    out = panel.slice(panel.search(/History/), panel.search(/History/) + 700);
    await page.screenshot({ path: `reports/Audit-History/shots/p4-${ent}-${id}-history-tab.png`, fullPage: true });
    const bad = await page.locator('main').evaluate(m => [...m.querySelectorAll('*')].filter(e => !e.children.length && e.textContent.trim() && e.getBoundingClientRect().width && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis').map(e => e.textContent.trim().slice(0, 60)).slice(0, 8));
    out += ' || OVERFLOW ' + JSON.stringify(bad);
  }
  console.log(`\n${ent} ${id}: API=${a.totalCount} | tabs/buttons: ${JSON.stringify(labels)} icons: ${JSON.stringify(icons)}\n   ${out}`);
}
await browser.close();
