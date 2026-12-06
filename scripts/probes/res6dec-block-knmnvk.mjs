// 6 Dec 2026 (WRITE, cleanup of e2e test data only): set QA agent AG-00494 "QA Auto Agent E2E KNMNVK" (left On hold by a failed e2e run) to Blocked.
// Only agent 494, only if its name is the QA E2E agent; same steps as setStatus('Blocked') in tests/e2e/booking-flow.spec.ts.
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log, allowWrites: true });
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto('/agents/494/overview'); await page.waitForTimeout(8000);
const tabTitle = (await page.getByRole('tab').first().innerText()).trim();
if (!/QA Auto Agent E2E KNMNVK/.test(tabTitle)) { console.log('NOT the QA agent - stop:', tabTitle); await browser.close(); process.exit(1); }
await page.locator('main').getByRole('button', { name: 'Edit', exact: true }).first().click(); await page.waitForTimeout(2000);
await page.locator('main input[value="Approved"], main input[value="On hold"], main input[value="On Hold"], main input[value="Blocked"]').first().click();
await page.getByRole('option', { name: 'Blocked', exact: true }).click();
const done = page.waitForResponse(r => /\/agent\/agents\/494$/.test(r.url()) && r.request().method() === 'PUT', { timeout: 30000 });
await page.locator('main').getByRole('button', { name: 'Save', exact: true }).last().click();
const r = await done; console.log('PUT', r.status());
await page.goto('/agents'); await page.waitForTimeout(7000);
await page.locator('main thead th').filter({ hasText: /^Name/ }).first().hover();
await page.getByPlaceholder(/Search name/i).fill('KNMNVK'); await page.waitForTimeout(4000);
console.log('NOW:', JSON.stringify(await page.locator('main tbody tr:visible').evaluateAll(rs => rs.map(x => x.innerText.replace(/\s+/g, ' ').trim()))));
console.log('WRITES:', JSON.stringify(log));
await browser.close();
