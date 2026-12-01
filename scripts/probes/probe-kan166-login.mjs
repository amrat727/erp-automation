// Helper (not a test): KAN-166 step 1/2 - does a fresh sign-in ask for the authenticator code / QR setup?
// Uses the login already saved in .env (company admin). Types no code; only screenshots each screen.
//   node scripts/probes/probe-kan166-login.mjs
import 'dotenv/config';
import { chromium } from '@playwright/test';
import fs from 'fs';

const OUT = 'screenshots/kan-166'; fs.mkdirSync(OUT, { recursive: true });
const base = process.env.BASE_URL || 'https://erp.nexgenpilot.com';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
await page.goto(base + '/login'); await page.waitForTimeout(4000);
await page.screenshot({ path: `${OUT}/login-1-form.png` });
const inputs = page.locator('input:visible');
console.log('login form fields:', JSON.stringify(await inputs.evaluateAll(els => els.map(e => e.placeholder || e.name || e.type))));
const fill = async (re, v) => { const f = page.locator('input:visible').filter({ has: page.locator('xpath=.') }).and(page.locator(`input[placeholder]`)); const el = (await f.all()).find(async () => true); return el; };
// fill by placeholder / type
for (const el of await inputs.all()) {
  const ph = ((await el.getAttribute('placeholder')) || (await el.getAttribute('name')) || '').toLowerCase();
  const type = (await el.getAttribute('type')) || '';
  if (type === 'password') await el.fill(process.env.ERP_PASSWORD);
  else if (/user|email/.test(ph)) await el.fill(process.env.ERP_USERNAME);
  else if (/company|code/.test(ph)) await el.fill(process.env.ERP_COMPANY_CODE || '');
}
await page.getByRole('button', { name: /sign in|log in|login/i }).first().click();
await page.waitForFunction(() => !/Signing in/i.test(document.body.innerText), null, { timeout: 150000 }).catch(() => {}); await page.waitForTimeout(5000);
const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
console.log('after sign-in URL:', page.url().replace(base, ''));
console.log('code / QR screen shown:', /authenticator|6-digit|verification code|scan|two-step|Can't Scan/i.test(text));
console.log('screen text:', text.slice(0, 300));
await page.screenshot({ path: `${OUT}/login-2-after-password.png` });
await browser.close();
