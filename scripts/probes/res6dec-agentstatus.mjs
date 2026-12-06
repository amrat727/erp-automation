// 6 Dec 2026 (READ-ONLY): agent detail Edit - how the Status is set on v1.0.2 (QA agent KNMNVK). Saves blocked (probe-lib); Edit is cancelled.
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/agents'); await page.waitForTimeout(7000);
await page.locator('main thead th').filter({ hasText: /^Name/ }).first().hover();
await page.getByPlaceholder(/Search name/i).fill('KNMNVK'); await page.waitForTimeout(4000);
console.log('ROW:', JSON.stringify(await page.locator('main tbody tr:visible').evaluateAll(rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()))));
await page.locator('main tbody tr', { hasText: 'KNMNVK' }).first().locator('td').first().click();
await page.waitForTimeout(7000);
console.log('URL', page.url(), 'tabs', JSON.stringify((await page.getByRole('tab').allInnerTexts()).map(clean)));
console.log('BUTTONS', JSON.stringify([...new Set((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean))]));
const edit = page.locator('main').getByRole('button', { name: 'Edit', exact: true }).first();
if (await edit.count()) { await edit.click(); await page.waitForTimeout(2500); }
console.log('AFTER EDIT status controls:', JSON.stringify(await page.locator('main :is(button,input,[role=combobox],[role=radio])').evaluateAll(es => es.filter(e => /Approved|On hold|On Hold|Blocked|Status/i.test((e.innerText || '') + (e.value || '') + (e.getAttribute('aria-label') || ''))).map(e => `${e.tagName}|${(e.innerText || '').trim()}|val=${e.value || ''}|aria=${e.getAttribute('aria-label') || ''}|pressed=${e.getAttribute('aria-pressed')}|role=${e.getAttribute('role') || ''}`))));
await page.screenshot({ path: 'screenshots/res6dec/agent-edit.png', fullPage: true });
const cancel = page.locator('main').getByRole('button', { name: 'Cancel', exact: true }).last();
if (await cancel.count()) await cancel.click();
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
