// Helper (not a test): KAN-166 steps 4 + 6 as PLATFORM ADMIN - set "Two-Step Sign-In" for one company (user approved),
// save Restrictions, and check every other company detail is unchanged after the save.
//   node scripts/probes/kan166-switch.mjs <Company name> <on|off>
import 'dotenv/config';
import { chromium } from '@playwright/test';
import fs from 'fs';

const [COMPANY = 'Sandbox', WANT = 'on'] = process.argv.slice(2);
const { ERP_PLATFORM_USERNAME: USER, ERP_PLATFORM_PASSWORD: PASS, ERP_PLATFORM_COMPANY_CODE: CODE = '' } = process.env;
const OUT = 'screenshots/kan-166/platform'; fs.mkdirSync(OUT, { recursive: true });
const base = process.env.BASE_URL || 'https://erp.nexgenpilot.com';
const clean = s => (s || '').replace(/[ \t\r\n​]+/g, ' ').trim();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
page.setDefaultTimeout(30000);
const tag = `${COMPANY.toLowerCase().replace(/\W+/g, '-')}-${WANT}`;

await page.goto(base + '/login'); await page.waitForTimeout(4000);
for (const el of await page.locator('input:visible').all()) {
  const ph = ((await el.getAttribute('placeholder')) || '').toLowerCase(), type = (await el.getAttribute('type')) || '';
  if (type === 'password') await el.fill(PASS); else if (/user|email/.test(ph)) await el.fill(USER); else if (/code/.test(ph)) await el.fill(CODE);
}
await page.getByRole('button', { name: /sign in/i }).first().click();
await page.waitForURL(/dashboard/, { timeout: 150000 });

const saves = [];
page.on('response', r => { const m = r.request().method(); if (['POST', 'PUT', 'PATCH'].includes(m) && !/hubs\//.test(r.url())) saves.push(`${m} ${r.url().replace(/https?:\/\/[^/]+/, '')} -> ${r.status()}`); });
const openCompany = async () => {
  await page.goto(base + '/companies'); await page.locator('main tbody tr').filter({ hasText: /[A-Za-z]/ }).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(1500);
  await page.locator('main tbody tr').filter({ hasText: COMPANY }).first().locator('td').first().click();
  await page.locator('main').getByText(/^Two-Step Sign-In/).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(4000);
};
// all field values in view mode (label -> value), from each input/readonly box
const details = () => page.evaluate(() => {
  const out = {};
  for (const lab of document.querySelectorAll('main label, main [class*=label]')) {
    const name = (lab.textContent || '').replace(/[*\s​]+/g, ' ').trim(); if (!name || name.length > 40) continue;
    let box = lab.parentElement; for (let k = 0; k < 3 && box && !box.querySelector('input, [class*=value], [class*=field]'); k++) box = box.parentElement;
    const inp = box?.querySelector('input, textarea');
    out[name] = inp ? (inp.type === 'checkbox' ? String(inp.checked) : inp.value) : (box?.innerText || '').replace(name, '').replace(/\s+/g, ' ').trim();
  }
  return out;
});

await openCompany();
const before = await details(); const beforeText = clean(await page.locator('main').innerText());
console.log('before:', JSON.stringify(before));
// the Restrictions card's own Edit = the last Edit button on the page (the top one edits the whole company)
const label = page.locator('main').getByText(/^Two-Step Sign-In/).first();
await label.scrollIntoViewIfNeeded();
// the Restrictions card = nearest ancestor of the label that also holds the "Restrictions" heading
const card = label.locator('xpath=ancestor::*[.//*[normalize-space(text())="Restrictions"]][1]');
console.log('Restrictions card text:', clean(await card.innerText()).slice(0, 150));
await card.getByText(/^Edit$/).last().click(); await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/4-${tag}-edit.png` });
const section = card;
const field = label.locator('xpath=ancestor::*[.//input[@type="checkbox"] or .//*[@role="switch"]][1]');
const sw = field.locator('input[type=checkbox], [role=switch]').first();
console.log('switch field:', clean(await field.innerText()).slice(0, 120), '| switches in field:', await field.locator('input[type=checkbox], [role=switch]').count());
if ((await field.locator('input[type=checkbox], [role=switch]').count()) !== 1 || !/Two-Step Sign-In/.test(await field.innerText())) { console.log('STOP: not exactly one switch in the Restrictions card - nothing changed'); await browser.close(); process.exit(1); }
const isOn = async () => (await sw.getAttribute('aria-checked')) === 'true' || await sw.isChecked().catch(() => false);
console.log('switch before:', await isOn());
if ((await isOn()) !== (WANT === 'on')) { await sw.click({ force: true }); await page.waitForTimeout(800); }
console.log('switch now:', await isOn());
await page.screenshot({ path: `${OUT}/5-${tag}-set.png` });
await section.getByRole('button', { name: /^Save$/i }).click();
await page.waitForTimeout(6000);
const msg = clean(await page.locator('body').innerText()).match(/[^.]*(saved|updated|success|error|failed|required)[^.]*\.?/i)?.[0];
console.log('after Save message:', msg || '(none)', '| requests:', JSON.stringify(saves));
await page.screenshot({ path: `${OUT}/6-${tag}-saved.png` });

// step 6: reload and compare every detail
await openCompany();
const after = await details(); const afterText = clean(await page.locator('main').innerText());
const changed = Object.keys({ ...before, ...after }).filter(k => before[k] !== after[k]).map(k => `${k}: "${before[k]}" -> "${after[k]}"`);
console.log('after reload:', JSON.stringify(after));
console.log('changed fields:', JSON.stringify(changed));
console.log('page text identical apart from the switch:', beforeText.replace(/Two-Step Sign-In (Yes|No)/, '') === afterText.replace(/Two-Step Sign-In (Yes|No)/, ''));
const t = afterText.match(/Two-Step Sign-In \w+/)?.[0]; console.log('now shows:', t);
await page.locator('main').getByText(/^Two-Step Sign-In/).first().scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/7-${tag}-after-reload.png` });
await browser.close();
