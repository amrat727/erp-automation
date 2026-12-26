// 26 Dec retest, READ ONLY: transfer "Upgrade products" options on 105 (KAN-402), alternates options, 104 Policies edit UI,
// reservation 830 Itinerary tab grid at 1500 px (KAN-403).
import { session, clean } from './lib.mjs';
import fs from 'fs';
const D = 'reports/Package-Validation/26dec/shots';
const shot = (p, n, full = true) => p.screenshot({ path: `${D}/${n}.png`, fullPage: full, timeout: 60000 }).catch(() => {});
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1100 });
const vis = l => l.filter({ visible: true });
const out = {};
const panel = () => vis(page.locator('main')).last();
try {
  await page.goto('/packages/105/upgrades'); await page.waitForTimeout(9000);
  const inputs = panel().getByText('Upgrade products');
  out.upgradeProductBoxes = await inputs.count();
  for (let i = 0; i < out.upgradeProductBoxes; i++) {
    const inp = inputs.nth(i).locator('xpath=following::input[1]'); await inp.click(); await page.waitForTimeout(2500);
    out['upgradeProducts' + i] = (await vis(page.getByRole('option')).allInnerTexts()).map(clean); if (i === 0) await shot(page, 'r2-105-transfer-options', false);
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  }
  await page.goto('/packages/105/alternates'); await page.waitForTimeout(9000);
  out.alternates = clean(await panel().innerText()).split('Alternates\n').pop().slice(0, 1200);
  await page.goto('/packages/104'); await page.waitForTimeout(9000);
  const pol = vis(page.getByRole('tab', { name: /^Policies/ })).first(); await pol.click(); await page.waitForTimeout(3000);
  const t = clean(await panel().innerText()); out.policies104 = t.slice(t.lastIndexOf('Policies'), t.lastIndexOf('Policies') + 2000);
  out.policyButtons = (await vis(panel().getByRole('button')).allInnerTexts()).map(clean).filter(Boolean).slice(-20);
  await shot(page, 'r2-104-policies');
  await page.goto('/reservations/830'); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
  out.itin830 = await page.evaluate(() => { const ts = [...document.querySelectorAll('table')].filter(x => x.offsetParent && /Meal|Room/i.test(x.querySelector('thead')?.innerText || ''));
    return ts.map(t => ({ hs: [...t.querySelectorAll('thead th')].map(h => h.innerText.trim() + ':' + Math.round(h.getBoundingClientRect().width)),
      rows: [...t.querySelectorAll('tbody tr')].slice(0, 6).map(r => [...r.querySelectorAll('td')].map(td => td.innerText.trim().replace(/\s+/g, ' ').slice(0, 40) + ([td, ...td.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2) ? ' [CUT]' : ''))) })); });
  await shot(page, 'r2-830-itinerary', false);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'r2-error'); }
fs.writeFileSync('scratch/pkg26/r2.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 15000));
await browser.close();
