// Helper (not a test): KAN-166 as PLATFORM ADMIN - READ-ONLY look at the platform menus and the
// "Two-Step Sign-In" switch for each company (Company > Overview > Restrictions). Nothing is clicked on the switch,
// nothing is saved: after sign-in every PUT/PATCH/DELETE and every non-search POST is blocked and logged.
// Needs ERP_PLATFORM_COMPANY_CODE (may be empty), ERP_PLATFORM_USERNAME, ERP_PLATFORM_PASSWORD in .env (added by the user).
//   node scripts/probes/probe-kan166-platform.mjs
import 'dotenv/config';
import { chromium } from '@playwright/test';
import fs from 'fs';

const { ERP_PLATFORM_USERNAME: USER, ERP_PLATFORM_PASSWORD: PASS, ERP_PLATFORM_COMPANY_CODE: CODE = '' } = process.env;
if (!USER || !PASS) { console.log('ERP_PLATFORM_USERNAME / ERP_PLATFORM_PASSWORD are not in .env yet'); process.exit(1); }
const OUT = 'screenshots/kan-166/platform'; fs.mkdirSync(OUT, { recursive: true });
const base = process.env.BASE_URL || 'https://erp.nexgenpilot.com';
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
page.setDefaultTimeout(30000);

// sign in
await page.goto(base + '/login'); await page.waitForTimeout(4000);
for (const el of await page.locator('input:visible').all()) {
  const ph = ((await el.getAttribute('placeholder')) || '').toLowerCase(), type = (await el.getAttribute('type')) || '';
  if (type === 'password') await el.fill(PASS);
  else if (/user|email/.test(ph)) await el.fill(USER);
  else if (/code/.test(ph)) await el.fill(CODE);
}
await page.getByRole('button', { name: /sign in/i }).first().click();
await page.waitForFunction(() => !/Signing in/i.test(document.body.innerText), null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(5000);
const after = clean(await page.locator('body').innerText());
console.log('after sign-in URL:', page.url().replace(base, ''), '| code / QR screen:', /authenticator|6-digit|verification code|scan|two-step/i.test(after));
await page.screenshot({ path: `${OUT}/1-after-sign-in.png` });
if (!/dashboard|companies/.test(page.url())) { console.log('screen text:', after.slice(0, 400)); await browser.close(); process.exit(0); }

// from here on: read-only
const blocked = [];
await page.route('**/*', r => { const q = r.request(), m = q.method();
  if (m === 'GET' || q.resourceType() !== 'fetch' && q.resourceType() !== 'xhr' || (m === 'POST' && /search|list|query|filter|lookup/i.test(q.url()))) return r.continue();
  blocked.push(`${m} ${q.url().replace(/https?:\/\/[^/]+/, '')}`); return r.abort(); });

// platform side menu
const menu = (await page.locator('nav, aside').first().innerText().catch(() => '')).split('\n').map(clean).filter(Boolean);
console.log('platform menu:', JSON.stringify(menu));

// companies and their Two-Step Sign-In switch
const openList = async () => { await page.goto(base + '/companies'); await page.locator('main tbody tr').filter({ hasText: /[A-Za-z]/ }).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(1500); };
await openList();
await page.screenshot({ path: `${OUT}/2-companies.png` });
const rows = (await page.locator('main tbody tr').allInnerTexts()).map(clean).filter(Boolean);
console.log('companies:', JSON.stringify(rows));
for (let i = 0; i < rows.length; i++) {
  const name = rows[i].split(' support@')[0].trim();
  if (i) await openList();
  await page.locator('main tbody tr').filter({ hasText: name }).first().locator('td').first().click();
  await page.getByText(/^Overview$/).first().waitFor({ timeout: 90000 }).catch(() => {}); await page.waitForTimeout(6000);
  const tabs = (await page.getByRole('tab').allInnerTexts()).map(clean);
  const sw = await page.evaluate(() => {
    const lab = [...document.querySelectorAll('main *')].find(e => !e.children.length && /two-step sign-in/i.test(e.textContent || ''));
    if (!lab) return null;
    let box = lab; for (let k = 0; k < 6 && box && !box.querySelector('input[type=checkbox], [role=switch]'); k++) box = box.parentElement;
    const s = box?.querySelector('input[type=checkbox], [role=switch]');
    return { label: lab.textContent.trim(), on: s ? (s.getAttribute('aria-checked') ?? s.checked) : 'switch not found', nearText: (box?.innerText || '').replace(/[ \t\r\n]+/g, ' ').slice(0, 250) };
  });
  const body = clean(await page.locator('main').innerText()); const r = body.search(/Restrictions/);
  console.log(`company "${name}": tabs ${JSON.stringify(tabs)} | Two-Step Sign-In =`, JSON.stringify(sw), '| Restrictions text:', r >= 0 ? body.slice(r, r + 300) : '(none)');
  const lab = page.getByText(/two-step sign-in/i).first();
  if (await lab.isVisible().catch(() => false)) await lab.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/3-company-${i + 1}.png` });
}
console.log('blocked (nothing saved):', JSON.stringify(blocked));
await browser.close();
