// 14 Dec 2026 (READ-ONLY): second pass of the Audit History check.
// (a) screens where pass 1 found no Audit History button: wait longer, screenshot the toolbar, list the buttons
// (b) screens with "0 changes": how many rows the screen shows (data with no history = changes not audited)
// (c) RECORD-level audit: open the first record of Reservations / Agents / Contracts / Quotes / Packages / Enquiries / Journals and click its own audit icon
import fs from 'fs';
import { open } from '../lib/probe-lib.mjs';
const OUT = 'reports/Audit-History'; const res = {};
const { browser, page } = await open({});
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
const btns = async () => (await page.locator('main button:visible, header button:visible').evaluateAll(b => b.map(x => (x.innerText || x.getAttribute('aria-label') || x.getAttribute('title') || '').trim()).filter(Boolean)));
const audit = page.locator('button:visible').filter({ hasText: /audit/i }).or(page.locator('button[aria-label*="udit" i]:visible, button[title*="udit" i]:visible, [role=menuitem]:visible:has-text("Audit")'));
async function readDialog(name) {
  await page.waitForTimeout(7000);
  const dlg = page.locator('[role=dialog]:visible').last();
  const t = clean(await dlg.innerText().catch(() => ''));
  await dlg.screenshot({ path: `${OUT}/shots/p2-${name}.png` }).catch(() => {});
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
  return t.slice(0, 1500);
}
// (a)
for (const u of ['/status', '/sales-channels', '/dashboard', '/states', '/markets', '/desk-locations', '/excursion-setup', '/bankreconciliation', '/servicetypeaccounts', '/amendments', '/system/configurations', '/portal-cms/offers', '/portal-cms/deals', '/portal-cms/slider', '/portal-cms/packages', '/receivables', '/payables']) {
  await page.goto(u); await page.waitForTimeout(20000);
  const n = await audit.count();
  res[u] = { pass: 'a', auditButtons: n, buttons: (await btns()).slice(0, 25), heading: clean(await page.locator('main h1, main h2').first().innerText().catch(() => '')) };
  await page.screenshot({ path: `${OUT}/shots/p2-nobtn${u.replace(/\W+/g, '-')}.png` });
  if (n) { await audit.first().click(); res[u].dialog = await readDialog('nobtn' + u.replace(/\W+/g, '-')); }
  console.log('A', u, n, res[u].heading, JSON.stringify(res[u].buttons).slice(0, 200));
}
// (b)
for (const u of ['/airports', '/bankreconaccounts', '/feedback', '/system/data-retention', '/price-rules']) {
  await page.goto(u); await page.waitForTimeout(15000);
  res[u] = { pass: 'b', rows: await page.locator('main tbody tr:visible').count(), text: clean(await page.locator('main').innerText()).slice(0, 400) };
  console.log('B', u, 'rows', res[u].rows, res[u].text.slice(0, 160));
}
// (c)
for (const [u, name] of [['/reservations', 'reservation'], ['/agents', 'agent'], ['/contracts', 'contract'], ['/quotes', 'quote'], ['/packages', 'package'], ['/enquiries', 'enquiry'], ['/journals', 'journal'], ['/agentinvoices', 'agent-invoice'], ['/users', 'user']]) {
  await page.goto(u); await page.waitForTimeout(15000);
  const row = page.locator('main tbody tr:visible').first();
  if (!(await row.count())) { console.log('C', u, 'no rows'); continue; }
  const rowText = clean(await row.innerText()).slice(0, 120);
  // row action menu first (… / kebab), else open the record
  let opened = 'record';
  await row.click(); await page.waitForTimeout(12000);
  const where = page.url();
  const n = await audit.count();
  const r = { pass: 'c', rowText, url: where, auditButtons: n, buttons: (await btns()).slice(0, 30) };
  if (n) {
    await audit.first().click(); r.dialog = await readDialog('record-' + name);
    r.sameAsList = null;
  }
  res['record:' + name] = r;
  console.log('C', name, where, 'audit buttons', n, '|', (r.dialog || '').slice(0, 300));
}
fs.writeFileSync(`${OUT}/pass2.json`, JSON.stringify(res, null, 1)); await browser.close();
