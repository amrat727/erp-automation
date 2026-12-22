// READ ONLY (writes blocked): where can a user see trial balance / ledger / P&L / balance sheet?
import { open, text } from '../../scripts/lib/probe-lib.mjs';
import fs from 'fs';
const log = []; const { browser, page } = await open({ log }); const out = {};
await page.goto('/dashboard'); await page.waitForTimeout(9000);
// expand all side menus
for (const m of ['Core', 'Finance', 'System', 'Content Studio', 'Operations']) { await page.locator('nav, aside').getByText(m, { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800); }
out.menu = (await page.locator('nav, aside').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-menu.png', fullPage: true }).catch(() => {});
// global search
out.search = {};
for (const q of ['trial', 'ledger', 'balance sheet', 'profit', 'statement', 'ageing', 'vat', 'report']) {
  await page.keyboard.press('Control+k'); await page.waitForTimeout(1500);
  await page.keyboard.type(q); await page.waitForTimeout(3500);
  out.search[q] = (await page.locator('[role=dialog], .MuiDialog-root, .MuiPopover-root').last().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 600);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
}
// playground new report: data sources
await page.goto('/playground/new'); await page.waitForTimeout(10000);
out.playground = (await text(page)).slice(0, 3000);
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-playground-new.png', fullPage: true }).catch(() => {});
await page.goto('/playground'); await page.waitForTimeout(9000);
out.playgroundHome = (await text(page)).slice(0, 3000);
// chart of accounts: click first account row
await page.goto('/chartofaccounts'); await page.waitForTimeout(9000);
await page.locator('main').getByText('1110', { exact: true }).first().click().catch(e => out.coaClickErr = e.message);
await page.waitForTimeout(6000); out.coaRow = page.url() + ' | ' + (await text(page, 'body')).slice(0, 2000);
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-coa-row.png', fullPage: true }).catch(() => {});
// receivables: pick first agent
await page.goto('/receivables'); await page.waitForTimeout(9000);
const sel = page.locator('main input').first(); await sel.click().catch(() => {}); await page.waitForTimeout(2000);
out.recvOptions = (await page.locator('[role=listbox], .MuiAutocomplete-popper').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 800);
await page.locator('[role=option]').filter({ hasText: 'Corniche' }).first().click().catch(e => out.recvErr = e.message);
await page.waitForTimeout(8000); out.recv = (await text(page)).slice(0, 3000);
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-receivables-corniche.png', fullPage: true }).catch(() => {});
await page.goto('/financialperiods'); await page.waitForTimeout(9000);
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-periods-top.png' }).catch(() => {});
fs.writeFileSync('scratch/acct22/p0-find.json', JSON.stringify(out, null, 1)); fs.writeFileSync('scratch/acct22/p0-find-blocked.log', log.join('\n'));
await browser.close();
