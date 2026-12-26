// WRITE (own agent 807): Overview > Edit > turn the portal access switch ON/OFF (STATE=on|off) > Save. PROBE=1 just lists switches.
import { session, shot, clean, toast } from './lib.mjs';
const ST = process.env.STATE || 'on'; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: process.env.PROBE !== '1' }); await page.setViewportSize({ width: 1500, height: 1500 });
const out = { ST };
try {
  await page.goto('/agents/807/overview'); await page.waitForTimeout(10000);
  const main = vis(page.locator('main')).last(); await main.getByRole('button', { name: /^Edit$/ }).first().click(); await page.waitForTimeout(2500);
  out.switches = await main.locator('input[type=checkbox]').evaluateAll(e => e.map(x => `${x.getAttribute('aria-label') || x.name || x.closest('label')?.innerText || ''}=${x.checked}`));
  const t = clean(await main.innerText()); const i = t.search(/Portal access|Portal|API access/); out.ctx = t.slice(Math.max(0, i - 100), i + 300);
  if (process.env.PROBE !== '1') {
    const lab = process.env.LABEL || 'Portal access';
    const sw = main.locator(`input[type=checkbox][aria-label="${lab}"]`).first();
    const was = await sw.isChecked(); out.was = was; if ((ST === 'on') !== was) await sw.click({ force: true }); await page.waitForTimeout(800);
    api.length = 0; await main.getByRole('button', { name: /^Save/ }).first().click(); await page.waitForTimeout(6000); out.toast = await toast(page);
    out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${(a.req.match(/"apiAccessEnabled":\w+/) || [''])[0]} ${a.res.slice(0, 120)}`); await shot(page, 'P-807-portal-' + ST);
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'P-807-portal-error'); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
