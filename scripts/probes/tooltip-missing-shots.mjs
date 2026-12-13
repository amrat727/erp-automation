// 13 Dec 2026 READ-ONLY: screenshots of screens / fields that have no (i) tooltip, for the Jira bugs. Saves are blocked.
// Run: node scripts/probes/tooltip-missing-shots.mjs [caseId]
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';
const DIR = 'screenshots/tooltip-bugs'; fs.mkdirSync(DIR, { recursive: true });
const ONLY = process.argv[2];
const log = []; const { browser, page } = await open({ log });
const W = ms => page.waitForTimeout(ms);
const add = async () => { await page.locator('main').getByRole('button', { name: /^(\+\s*)?(Add|New|Create)/ }).first().click(); await W(4000); };
const tab = async name => { await page.locator('main [role=tab]', { hasText: name }).first().click(); await W(4000); };
const shot = async (id, full = false) => { await page.screenshot({ path: `${DIR}/${id}.png`, fullPage: full }); const n = await page.locator('span[aria-label] svg path[d^="M11 7h2v2h-2z"]').filter({ visible: true }).count(); console.log(id, 'saved | visible (i) icons:', n); };
const C = {
  'M1-core-supplement': async () => { await page.goto('/supplements'); await W(8000); await add(); await shot('M1-core-supplement'); },
  'M2-package': async () => { await page.goto('/packages'); await W(9000); await shot('M2-package'); },
  'M3-finance-tax': async () => { await page.goto('/tax'); await W(8000); await add(); await shot('M3-finance-tax'); },
  'M4-supplier-payment-due': async () => { await page.goto('/suppliers/408/overview'); await W(10000); await tab('Financials'); await shot('M4-supplier-payment-due', true); },
  'M5-agent-markup': async () => { await page.goto('/agents'); await W(9000); await page.locator('main tbody tr').first().click(); await W(7000); await tab('Financials'); await shot('M5-agent-markup', true); },
  'M6-contract-rate-for': async () => { await page.goto('/contracts'); await W(9000); await page.locator('main tbody tr', { hasText: 'Creekside' }).first().click(); await W(8000); await shot('M6-contract-rate-for', true); },
  'M7-reservation-booking-type': async () => { await page.goto('/reservations'); await W(9000); await page.locator('main tbody tr').first().click(); await W(7000); await shot('M7-reservation-booking-type', true); },
  'M8-quote': async () => { await page.goto('/quotes'); await W(9000); await add(); await shot('M8-quote', true); },
  'M9-price-rule': async () => { await page.goto('/price-rules'); await W(9000); await add(); await shot('M9-price-rule', true); },
};
try {
  for (const [id, fn] of Object.entries(C)) { if (ONLY && id !== ONLY) continue; try { await fn(); } catch (e) { console.log(id, 'FAILED', String(e).split('\n')[0].slice(0, 160)); } }
} finally { console.log('WRITES sent:', JSON.stringify(log.filter(x => x.startsWith('SENT')))); await browser.close(); }
