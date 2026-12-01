// Helper (not a test): READ-ONLY checks for KAN-166 (two-step sign-in) - the parts that need no authenticator code:
//  7. a company admin does not see the "Two-Step Sign-In" switch (Company > Restrictions)
//  + Supplier list shows Code before Name; Amendment Requests count badge is red.  Every save is BLOCKED.
//   node scripts/probes/probe-kan166.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const OUT = 'screenshots/kan-166'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page } = await open({});
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();

// who am I (role)
await page.goto('/users'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(2000);
console.log('signed-in user row:', clean(await page.locator('main tbody tr').filter({ hasText: 'sahil' }).first().innerText()).slice(0, 120));

// 7. Company > Restrictions: no Two-Step Sign-In switch for a company admin
await page.goto('/companies'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(2000);
await page.locator('main tbody tr').first().locator('td').first().click(); await page.waitForTimeout(5000);
const tab = page.getByRole('tab', { name: /Restriction/i }).first();
if (await tab.isVisible().catch(() => false)) { await tab.click(); await page.waitForTimeout(3000); }
else { const sec = page.getByText(/^Restrictions$/).first(); if (await sec.isVisible().catch(() => false)) { await sec.scrollIntoViewIfNeeded(); await page.waitForTimeout(1500); } }
const body = clean(await page.locator('main').innerText());
const i = body.search(/Restriction/i);
console.log('7. company page sections:', JSON.stringify((await page.getByRole('tab').allInnerTexts()).map(clean)));
console.log('7. "Two-Step Sign-In" visible to this login:', /Two-Step Sign-In|Two-step sign-in|two step/i.test(body));
console.log('7. Restrictions area text:', i >= 0 ? body.slice(i, i + 300) : '(no Restrictions section found)');
await page.screenshot({ path: `${OUT}/7-company-restrictions.png`, fullPage: true });

// extra: Supplier list column order
await page.goto('/suppliers'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(2000);
console.log('extra: Supplier list columns:', JSON.stringify((await page.locator('main thead th').allInnerTexts()).map(clean).filter(Boolean)));
await page.screenshot({ path: `${OUT}/supplier-columns.png` });

// extra: Amendment Requests count badge colour (side menu and list)
const badge = await page.evaluate(() => {
  const item = [...document.querySelectorAll('nav *')].find(e => /^Amendment Requests$/.test((e.innerText || '').trim()));
  const scope = item?.closest('a, [role=button], li') || item?.parentElement;
  const b = scope ? [...scope.querySelectorAll('*')].find(e => /^\d+$/.test((e.innerText || '').trim())) : null;
  return b ? { count: b.innerText.trim(), background: getComputedStyle(b).backgroundColor, color: getComputedStyle(b).color } : null;
});
console.log('extra: Amendment Requests badge (menu):', JSON.stringify(badge));
await page.goto('/reservations'); await page.waitForTimeout(5000);
const tabBadge = await page.evaluate(() => {
  const t = [...document.querySelectorAll('main *')].find(e => /^Amendment Requests\s*\d+$/.test((e.innerText || '').trim()) && e.children.length);
  const b = t ? [...t.querySelectorAll('*')].find(e => /^\d+$/.test((e.innerText || '').trim())) : null;
  return b ? { count: b.innerText.trim(), background: getComputedStyle(b).backgroundColor, color: getComputedStyle(b).color } : null;
});
console.log('extra: Amendment Requests badge (Reservation list):', JSON.stringify(tabBadge));
await page.screenshot({ path: `${OUT}/amendment-badge.png` });
await browser.close();
