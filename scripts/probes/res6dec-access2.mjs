// 6 Dec 2026 (READ-ONLY): KNMNVK status; Access tab edit mode of QA agent 495 (Edit -> read -> Cancel). Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/agents'); await page.waitForTimeout(7000);
await page.locator('main thead th').filter({ hasText: /^Name/ }).first().hover();
await page.getByPlaceholder(/Search name/i).fill('KNMNVK'); await page.waitForTimeout(4000);
console.log('KNMNVK:', JSON.stringify(await page.locator('main tbody tr:visible').evaluateAll(rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()))));
await page.goto('/agents/496/access'); await page.waitForTimeout(8000);
await page.locator('main').getByRole('button', { name: 'Edit', exact: true }).first().click(); await page.waitForTimeout(2500);
console.log('CHECKBOXES:', JSON.stringify(await page.locator('main input[type=checkbox]:visible, main [role=checkbox]:visible, main [role=switch]:visible').evaluateAll(es => es.map(e => `${e.getAttribute('aria-label') || e.closest('label')?.innerText?.trim() || e.parentElement?.innerText?.trim() || '?'}|checked=${e.checked ?? e.getAttribute('aria-checked')}|role=${e.getAttribute('role') || e.type}`))));
console.log('BUTTONS:', JSON.stringify([...new Set((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean))].slice(-20)));
await page.screenshot({ path: 'screenshots/res6dec/agent-access-edit.png', fullPage: true });
await page.locator('main').getByRole('button', { name: 'Cancel', exact: true }).last().click().catch(e => console.log('cancel', e.message.slice(0, 80)));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
