// 13 Dec 2026 READ-ONLY: list every screen in the ERP side menu by clicking each item and noting the URL. Saves are blocked.
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';
const { browser, page } = await open({});
const out = [];
const sideButtons = async () => page.locator('xpath=//*[self::nav or self::aside or contains(@class,"Drawer")]//*[@role="button" or self::button]').evaluateAll(b => b.filter(e => e.offsetParent && e.innerText.trim()).map(e => e.innerText.trim().split('\n')[0]));
try {
  await page.goto('/dashboard'); await page.waitForTimeout(12000);
  const top = [...new Set(await sideButtons())]; console.log('TOP', JSON.stringify(top));
  for (const t of top) {
    await page.goto('/dashboard'); await page.waitForTimeout(5000);
    const before = new Set(await sideButtons());
    await page.getByRole('button', { name: t, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(2500);
    const after = await sideButtons(); const kids = after.filter(x => !before.has(x));
    if (!kids.length) { out.push({ group: t, name: t, url: new URL(page.url()).pathname }); continue; }
    for (const k of kids) {
      await page.goto('/dashboard'); await page.waitForTimeout(4000);
      await page.getByRole('button', { name: t, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
      await page.getByRole('button', { name: k, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(2500);
      const sub = (await sideButtons()).filter(x => !after.includes(x) && !before.has(x));
      if (!sub.length) { out.push({ group: t, name: k, url: new URL(page.url()).pathname }); continue; }
      for (const s of sub) {
        await page.goto('/dashboard'); await page.waitForTimeout(4000);
        for (const c of [t, k, s]) { await page.getByRole('button', { name: c, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500); }
        await page.waitForTimeout(1500); out.push({ group: t + ' > ' + k, name: s, url: new URL(page.url()).pathname });
      }
    }
  }
} finally {
  fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1)); console.log(out.length); for (const o of out) console.log(o.url, '|', o.group, '|', o.name);
  await browser.close();
}
