// Helper (READ-ONLY): Portal CMS > Checkout Fields > Hotel (labels, rules, status) versus the real B2B hotel checkout form (stops before paying - no booking is made).
import { open, text } from '../lib/probe-lib.mjs';
import { chromium } from '@playwright/test';
const log = []; const { browser, page } = await open({ log });
await page.goto('/portal-cms/checkout'); await page.getByRole('button', { name: /^Hotel \d+ fields/ }).click({ timeout: 90000 }); await page.waitForTimeout(3500);
const main = (await text(page)).replace(/Nexgenpilot ©.*/, '');
console.log('CMS HOTEL:', main.slice(main.indexOf('Hotel checkout') >= 0 ? main.indexOf('Hotel checkout') : 0, 2600));
console.log('LABEL INPUTS', JSON.stringify(await page.locator('main input[aria-label="Label"]').evaluateAll(es => es.map(e => e.value))));
console.log('ACTION BUTTONS', JSON.stringify(await page.locator('main button[aria-label]').evaluateAll(b => [...new Set(b.map(x => x.getAttribute('aria-label')))])));
const b = await chromium.launch(); const ctx = await b.newContext({ baseURL: 'https://b2b.nexgenpilot.com', storageState: '../b2b-automation/playwright/.auth/b2b.json', viewport: { width: 1500, height: 950 } }); const p = await ctx.newPage();
const inD = new Date(Date.now() + 60 * 864e5), outD = new Date(inD.getTime() + 3 * 864e5);
await p.goto('/search/hotel'); await p.getByRole('button', { name: 'Skip' }).click({ timeout: 15000 }).catch(() => {}); const box = p.getByPlaceholder('Search city'); await box.waitFor({ timeout: 60000 }); await box.pressSequentially('Dubai', { delay: 120 }); await p.getByRole('option').filter({ hasText: 'Dubai' }).first().click({ timeout: 60000 });
await p.getByPlaceholder('Check-in – Check-out').click();
const month = d => d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
for (const d of [inD, outD]) { const day = p.locator(`[role=gridcell][data-timestamp="${new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()}"]`); for (let i = 0; i < 12 && !(await day.isVisible().catch(() => false)); i++) await p.getByRole('button', { name: /next month/i }).click(); await day.click(); await p.waitForTimeout(300); }
await p.keyboard.press('Escape'); await p.getByRole('button', { name: /^Search hotels$/i }).click();
const card = p.locator('div').filter({ hasText: 'Marina Bay Hotel' }).filter({ has: p.getByRole('button', { name: /See \d+ rooms/i }) }).last();
await card.getByRole('button', { name: /See \d+ rooms/i }).click({ timeout: 90000 });
await p.getByRole('button', { name: /^Book$/i }).first().click(); await p.waitForURL(/\/checkout/, { timeout: 60000 }); await p.waitForTimeout(8000);
console.log('B2B CHECKOUT LABELS', JSON.stringify(await p.locator('label').allInnerTexts()));
console.log('B2B CHECKOUT TEXT', (await p.locator('main, body').first().innerText()).replace(/\s+/g, ' ').slice(0, 1800));
await b.close(); await browser.close();
