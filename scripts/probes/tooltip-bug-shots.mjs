// 13 Dec 2026 READ-ONLY: screenshots of the wrong (i) tooltips with their popup open, for the Jira bugs. Saves are blocked.
// Run: node scripts/probes/tooltip-bug-shots.mjs [caseId]
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';
const DIR = 'screenshots/tooltip-bugs'; fs.mkdirSync(DIR, { recursive: true });
const ONLY = process.argv[2];
const log = []; const { browser, page } = await open({ log });
const W = ms => page.waitForTimeout(ms);
const tab = async name => { await page.locator('main [role=tab]', { hasText: name }).first().click(); await W(4000); };
async function hoverShot(id, tipPart, nth = 0) {
  const ic = page.locator(`span[aria-label*="${tipPart}"]`).filter({ visible: true }).nth(nth);
  await ic.scrollIntoViewIfNeeded(); await ic.hover(); await W(1200);
  const pop = (await page.locator('[role=tooltip]').allInnerTexts()).join(' | ');
  await page.screenshot({ path: `${DIR}/${id}.png` });
  console.log(id, pop ? 'OK' : 'NO POPUP', '|', pop.slice(0, 120));
}
const C = {
  'T1-crm-feedback': async () => { await page.goto('/reservations'); await W(9000); await page.locator('main tbody tr').first().click(); await W(6000); await tab('Feedback'); await hoverShot('T1-crm-feedback', 'Crm › Feedback'); },
  'T2-commercial-pricing-rules': async () => { await page.goto('/contracts'); await W(9000); await page.locator('main tbody tr', { hasText: 'Creekside' }).first().click(); await W(7000); await hoverShot('T2-commercial-pricing-rules', 'Commercial › Pricing rules'); },
  'T3-amenity-path': async () => { await page.goto('/suppliers/408/overview'); await W(10000); await hoverShot('T3-amenity-path', 'Core › Application › Amenity'); },
  'T4-realization': async () => { await page.goto('/paymentvouchers'); await W(9000); await page.locator('main').getByRole('button', { name: /^(\+\s*)?(Add|New)/ }).first().click(); await W(4000); await hoverShot('T4-realization', 'Finance › Configuration › Realization'); },
  'T5-journal-approvals': async () => { await page.goto('/accountingsettings'); await W(10000); await hoverShot('T5-journal-approvals', 'Journal Approvals'); },
  'T6-api-access': async () => { await page.goto('/agents'); await W(9000); await page.locator('main tbody tr').first().click(); await W(7000); await hoverShot('T6-api-access', "this agent's people can use the agent portal"); },
  'T7a-priority-contract': async () => { await page.goto('/contracts'); await W(9000); await page.locator('main tbody tr', { hasText: 'Creekside' }).first().click(); await W(7000); await hoverShot('T7a-priority-contract', 'the higher number wins'); },
  'T7b-priority-price-rule': async () => { await page.goto('/price-rules'); await W(9000); await page.locator('main').getByRole('button', { name: /^(\+\s*)?(Add|New)/ }).first().click(); await W(4000); await hoverShot('T7b-priority-price-rule', 'the lowest number wins'); },
  'T8-tourism-fee-aed': async () => { await page.goto('/contracts'); await W(9000); const row = page.locator('main tbody tr', { hasText: 'USD' }).first(); console.log('USD row:', (await row.innerText().catch(() => 'none')).replace(/\s+/g, ' ').slice(0, 120)); await row.click(); await W(7000); await hoverShot('T8-tourism-fee-aed', 'in AED'); },
  'T10-v1': async () => { await page.goto('/receivables'); await W(9000); await hoverShot('T10-v1', "v1's Receivable"); },
  'T11-pricing-rule-name': async () => { await page.goto('/suppliers/408/products'); await W(10000); await page.locator('main').getByRole('button', { name: 'Rate Check', exact: true }).or(page.locator('main [role=tab]', { hasText: 'Rate Check' })).first().click(); await W(6000); await hoverShot('T11-pricing-rule-name', 'Adds the agent'); },
};
try {
  for (const [id, fn] of Object.entries(C)) { if (ONLY && id !== ONLY) continue; try { await fn(); } catch (e) { console.log(id, 'FAILED', String(e).split('\n')[0].slice(0, 160)); } }
} finally { console.log('WRITES sent:', JSON.stringify(log.filter(x => x.startsWith('SENT')))); await browser.close(); }
