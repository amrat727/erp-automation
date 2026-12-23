// Contract 232 > Copy or roll over. PROBE=1: wrong inputs (saving blocked). Else: 1 year, 5 % uplift, name 'Al Wasl Evening Desert Safari 2028' (WRITE, own supplier 602).
import { session, shot, clean, toast, rec } from './lib.mjs';
const PROBE = process.env.PROBE === '1';
const { browser, page, api } = await session({ allowWrites: !PROBE }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = {};
const red = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 2 && e.innerText.length < 250).map(e => e.innerText.trim()));
async function open() {
  await page.goto('/suppliers/602/products'); await page.waitForTimeout(10000);
  await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: /^Desert Safari/ }).first().click(); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  const row = vis(main().locator('tbody tr')).filter({ has: page.getByText('Al Wasl Evening Desert Safari 2027', { exact: true }) }).first();
  await row.getByRole('button', { name: /^Copy or roll over/ }).click(); await page.waitForTimeout(2500); return vis(page.locator('[role=dialog]')).last(); }
try {
  let d = await open(); const ins = d.locator('input');
  if (PROBE) { out.cases = {};
    for (const [k, y, u, n] of [['years0', '0', '', 'x'], ['yearsNeg', '-1', '', 'x'], ['years5', '5', '', 'x'], ['upliftNeg60', '1', '-60', 'x'], ['uplift150', '1', '150', 'x'], ['upliftNeg100', '1', '-100', 'x'], ['nameEmpty', '1', '', ''], ['nameSpaces', '1', '', '   '], ['nameSame', '1', '', 'Al Wasl Evening Desert Safari 2027']]) {
      await ins.nth(0).fill(y); await ins.nth(1).fill(u); await ins.nth(2).fill(n); await page.keyboard.press('Tab'); await page.waitForTimeout(700);
      const btn = vis(d.getByRole('button', { name: 'Create Copy' })); out.cases[k] = { summary: clean(await d.innerText()).split('\n').find(l => /·/.test(l)), red: await red(), enabled: await btn.isEnabled() };
      if (await btn.isEnabled()) { api.length = 0; await btn.click(); await page.waitForTimeout(2500); out.cases[k].sent = api.map(a => `${a.m} ${a.url} ${a.status} ${(a.body || '').slice(0, 200)}`); out.cases[k].toast = await toast(page);
        if (!(await vis(page.locator('[role=dialog]')).count())) d = await open(); } }
  } else {
    await ins.nth(0).fill('1'); await ins.nth(1).fill('5'); await ins.nth(2).fill('Al Wasl Evening Desert Safari 2028'); await page.keyboard.press('Tab'); await page.waitForTimeout(700);
    out.summary = clean(await d.innerText()); await shot(page, 'p14-rollover-filled', false);
    api.length = 0; await vis(d.getByRole('button', { name: 'Create Copy' })).click(); await page.waitForTimeout(6000);
    out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`); out.url = page.url();
    const p = api.find(a => a.m === 'POST' && a.status < 300); if (p) { out.id = +(p.res.match(/\d+/) || [])[0]; rec({ kind: 'contract', id: out.id, name: 'Al Wasl Evening Desert Safari 2028' }); }
    await shot(page, 'p14-rollover-after');
  }
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, 'p14-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 5000)); await browser.close();
